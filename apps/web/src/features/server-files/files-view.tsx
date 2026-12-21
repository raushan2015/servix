// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { fileMediaType, type FileContent, type FileEntry } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useServers } from '@/features/server/api/queries';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from './api/invalidate';
import { useCopyEntry } from './api/actions/use-copy-entry';
import { useCreateFile } from './api/actions/use-create-file';
import { useDeleteEntry } from './api/actions/use-delete-entry';
import { useMakeFolder } from './api/actions/use-make-folder';
import { useMoveEntry } from './api/actions/use-move-entry';
import { useRenameEntry } from './api/actions/use-rename-entry';
import { useUploadFiles } from './api/actions/use-upload-files';
import { downloadUrl, useFolder, useRoots, useSearch, useStat, useStorage } from './api/queries';
import { PreviewPanel } from './components/bottom/preview-panel';
import { StorageCard } from './components/bottom/storage-card';
import { TerminalPanel } from './components/bottom/terminal-panel';
import { FileDetails, type DetailAction } from './components/details/file-details';
import { DestinationDialog } from './components/dialogs/destination-dialog';
import { MediaDialog } from './components/dialogs/media-dialog';
import { NameDialog } from './components/dialogs/name-dialog';
import { ShareDialog } from './components/dialogs/share-dialog';
import { EditorPanel, type OpenFile } from './components/editor/editor-panel';
import { FileList } from './components/file-list';
import { FilesHeader } from './components/files-header';
import { FilesToolbar, type ToolAction } from './components/files-toolbar';
import { FolderTree } from './components/folder-tree';
import { PathBar } from './components/path-bar';
import { join, nameOf, parentOf } from './files-format';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'media'; path: string; type: 'image' | 'video' }
  | { kind: 'folder' | 'file' }
  | { kind: 'rename' | 'move' | 'copy' | 'delete' | 'share'; path: string }
  | null;

/** My-server-Files.png — ?path= is the open folder, ?file= the selected entry. */
export function FilesView() {
  const { activeId, isRemote } = useActiveServer();
  return <FilesViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function FilesViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const { activeServer, hasScope } = useActiveServer();
  const canDownload = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:download'));
  const canUpload = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:upload'));
  const canWrite = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:write'));
  const canDelete = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:delete'));
  const canExec = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('terminal:access'));

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const roots = useRoots();
  const servers = useServers();
  const [cwdState, setCwd] = useState<string | null>(() => params.get('path'));
  const [selected, setSelected] = useState<string | null>(() => params.get('file'));
  const cwd = cwdState ?? roots.data?.[0]?.path ?? '/mnt';
  const folder = useFolder(cwd);
  const stat = useStat(selected);
  const storage = useStorage(cwd);
  const [q, setQ] = useState('');
  const search = useSearch(cwd, q);
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [back, setBack] = useState<string[]>([]);
  const [forward, setForward] = useState<string[]>([]);
  const [tabs, setTabs] = useState<OpenFile[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string>();
  const upload = useRef<HTMLInputElement>(null);

  const mkdir = useMakeFolder();
  const createFile = useCreateFile();
  const rename = useRenameEntry();
  const move = useMoveEntry();
  const copy = useCopyEntry();
  const del = useDeleteEntry();
  const uploadFiles = useUploadFiles();

  const nav = (next: { path?: string; file?: string | null }) => {
    const p = new URLSearchParams(typeof window === 'undefined' ? params : window.location.search);
    if (next.path !== undefined) {
      setCwd(next.path);
      p.set('path', next.path);
    }
    if (next.file === null) {
      setSelected(null);
      p.delete('file');
    } else if (next.file !== undefined) {
      setSelected(next.file);
      p.set('file', next.file);
    }
    if (typeof window !== 'undefined') window.history.replaceState(null, '', `${pathname}?${p}`);
  };
  const openFolder = (path: string, record = true) => {
    if (path === cwd) return;
    if (record) {
      setBack((b) => [...b, cwd]);
      setForward([]);
    }
    setQ('');
    nav({ path, file: null });
  };

  async function openFile(path: string) {
    if (!canDownload) {
      setError(tr('File read/download permission is required on this server.'));
      return;
    }
    if (!tabs.some((t) => t.path === path)) {
      try {
        const file = await withStepUp(() =>
          serverAwareApi<FileContent>(activeId, `/server/files/read?path=${encodeURIComponent(path)}`),
        );
        setTabs((t) => [...t, { path, file, text: file.content }]);
      } catch (e) {
        if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
        return;
      }
    }
    setActive(path);
  }
  const onOpen = (entry: FileEntry) => {
    if (entry.type === 'dir' || (entry.type === 'symlink' && entry.kind === 'Folder')) return openFolder(entry.path);
    const type = fileMediaType(entry);
    if (!type) return void openFile(entry.path);
    if (!canDownload) return setError(tr('File read/download permission is required on this server.'));
    setDialog({ kind: 'media', type, path: entry.path });
  };

  // Sidebar Quick Actions: ?action=upload|folder|file|terminal
  const intent = params.get('action');
  const [terminal, setTerminal] = useState(true);
  useEffect(() => {
    if (!intent) return;
    const p = new URLSearchParams(params);
    p.delete('action');
    router.replace(`${pathname}?${p}`, { scroll: false });
    if (intent === 'upload') upload.current?.click();
  }, [intent, params, pathname, router]);
  // Open the requested dialog once (the effect above then clears ?action= from the URL).
  const [handled, setHandled] = useState<string | null>(null);
  if (intent && intent !== handled) {
    setHandled(intent);
    if (intent === 'folder' || intent === 'file') setDialog({ kind: intent });
  } else if (!intent && handled) setHandled(null);
  const shown = dialog;

  function onTool(a: ToolAction) {
    const sel = selected;
    if (a === 'upload') {
      if (!canUpload) return setError(tr('File upload permission is required on this server.'));
      upload.current?.click();
    } else if (a === 'folder' || a === 'file') {
      if (!canWrite) return setError(tr('File write permission is required on this server.'));
      setDialog({ kind: a });
    } else if (a === 'download' && sel) {
      if (!canDownload) return setError(tr('File read/download permission is required on this server.'));
      window.location.href = downloadUrl(sel, false, activeId);
    } else if (a === 'terminal') {
      setTerminal(true);
    } else if (a === 'versions' && sel) {
      nav({ file: sel });
    } else if (sel && a === 'delete') {
      if (!canDelete) return setError(tr('File delete permission is required on this server.'));
      setDialog({ kind: a, path: sel });
    } else if (sel && (a === 'rename' || a === 'move' || a === 'copy' || a === 'share')) {
      if (!canWrite) return setError(tr('File write permission is required on this server.'));
      setDialog({ kind: a, path: sel });
    }
  }
  function onDetail(a: DetailAction) {
    if (!stat.data) return;
    const p = stat.data.path;
    if (a === 'open' || a === 'edit') {
      if (a === 'open' || stat.data.type === 'dir') onOpen(stat.data);
      else void openFile(p);
    } else if (a === 'download') {
      if (!canDownload) return setError(tr('File read/download permission is required on this server.'));
      window.location.href = downloadUrl(p, false, activeId);
    } else if (a === 'delete') {
      if (!canDelete) return setError(tr('File delete permission is required on this server.'));
      setDialog({ kind: a, path: p });
    } else {
      if (!canWrite) return setError(tr('File write permission is required on this server.'));
      setDialog({ kind: a, path: p });
    }
  }
  const done = (p: Promise<unknown>) => p.catch((e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message));

  const entries = q.trim().length >= 2 ? (search.data ?? []) : (folder.data ?? []);
  const activeTab = tabs.find((t) => t.path === active);
  const previewContent = activeTab && activeTab.path === selected ? { content: activeTab.text, binary: activeTab.file.binary } : null;
  const hostName = isRemote ? activeServer.name : (servers.data?.[0]?.name ?? 'server');

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <FilesHeader path={cwd} storage={storage.data} />
      <div className="mt-[0.6rem]">
        <PathBar
          path={cwd}
          canBack={back.length > 0}
          canForward={forward.length > 0}
          onBack={() => {
            const prev = back.at(-1)!;
            setBack(back.slice(0, -1));
            setForward([cwd, ...forward]);
            openFolder(prev, false);
          }}
          onForward={() => {
            const next = forward[0]!;
            setForward(forward.slice(1));
            setBack([...back, cwd]);
            openFolder(next, false);
          }}
          onRefresh={() => void invalidateFiles(qc, activeId)}
          onOpen={(p) => openFolder(p)}
        />
      </div>
      <div className="mt-[0.6rem]">
        <FilesToolbar hasSelection={!!selected} isFile={stat.data?.type === 'file'} view={view} onView={setView} q={q} onQ={setQ} onAction={onTool} />
      </div>
      {error && (
        <p role="alert" className="mt-[0.4rem] flex justify-between rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.8rem] py-[0.3rem] text-[0.78rem] text-red">
          {error}
          <button type="button" onClick={() => setError(undefined)} className="text-ink-2">
            {tr('Dismiss')}
          </button>
        </p>
      )}
      <div className="mt-[0.6rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[11rem_minmax(0,1fr)] gap-[0.6rem]">
        <FolderTree current={cwd} onOpen={(p) => openFolder(p)} />
        <div className="flex min-h-0 flex-col gap-[0.6rem]">
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)_16.3rem] gap-[0.6rem]">
            <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel">
              {q.trim().length >= 2 && <p className="px-[0.6rem] pt-[0.4rem] text-[0.7rem] text-ink-2">{search.isFetching ? tr('Searching…') : tr('{length} match{v2} below {cwd}', { length: entries.length, v2: entries.length === 1 ? '' : 'es', cwd })}</p>}
              <FileList entries={entries} view={view} selected={selected} loading={folder.isLoading} onSelect={(e) => { nav({ file: e.path }); if (fileMediaType(e)) onOpen(e); }} onOpen={onOpen} />
            </section>
            <EditorPanel
              tabs={tabs}
              active={active}
              onActivate={(p) => {
                setActive(p);
                nav({ file: p });
              }}
              onClose={(p) => {
                const rest = tabs.filter((t) => t.path !== p);
                setTabs(rest);
                if (active === p) setActive(rest.at(-1)?.path ?? null);
              }}
              onChange={(p, text) => setTabs((ts) => ts.map((t) => (t.path === p ? { ...t, text } : t)))}
              onSaved={(p, file) => setTabs((ts) => ts.map((t) => (t.path === p ? { path: p, file, text: file.content } : t)))}
              onReload={(p) => {
                setTabs((ts) => ts.filter((t) => t.path !== p));
                void qc.invalidateQueries({ queryKey: qk.scoped(activeId, qk.files.text(p)) });
                setTimeout(() => void openFile(p), 0);
              }}
              onNew={() => setDialog({ kind: 'file' })}
            />
            {stat.data ? (
              <FileDetails stat={stat.data} onAction={onDetail} onClose={() => nav({ file: null })} />
            ) : (
              <div className="flex items-center justify-center rounded-card border border-dashed border-line p-[1rem] text-center text-[0.78rem] text-ink-2">{stat.error ? stat.error.message : tr('Select a file or folder to see its details.')}</div>
            )}
          </div>
          <div className="grid lg:h-[13rem] shrink-0 grid-cols-1 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1fr)_23.5rem] gap-[0.6rem]">
            {terminal ? (
              canExec ? (
                <TerminalPanel cwd={cwd} host={hostName} onClose={() => setTerminal(false)} />
              ) : (
                <div className="flex items-center justify-center rounded-card border border-dashed border-line p-[1rem] text-center text-[0.78rem] text-ink-2">
                  {tr('Inline shell commands require Terminal Access permission on this server.')}
                </div>
              )
            ) : (
              <button type="button" onClick={() => setTerminal(true)} className="rounded-card border border-dashed border-line text-[0.8rem] text-ink-2 hover:text-white">{tr('Open terminal here')}</button>
            )}
            <PreviewPanel stat={stat.data ?? null} content={previewContent} onOpen={onOpen} />
            <StorageCard storage={storage.data} />
          </div>
        </div>
      </div>

      <input
        ref={upload}
        type="file"
        multiple
        className="hidden"
        aria-label={tr('Upload files')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void done(uploadFiles.mutateAsync({ dir: cwd, files, confirmReplace: (n) => confirm(tr('{n} already exists. Replace it? (The old file is kept as a version.)', { n })) }));
        }}
      />
      {shown?.kind === 'media' && canDownload && (
        <MediaDialog path={shown.path} type={shown.type} onClose={() => setDialog(null)} />
      )}
      {uploadFiles.isPending && <p className="fixed right-[1.5rem] bottom-[2.5rem] z-50 rounded-[0.4rem] bg-brand-deep px-[1rem] py-[0.5rem] text-[0.8rem] text-white shadow-xl">{tr('Uploading…')}</p>}
      {(shown?.kind === 'folder' || shown?.kind === 'file') && (
        <NameDialog
          title={shown.kind === 'folder' ? tr('New Folder') : tr('New File')}
          submit={tr('Create')}
          onSubmit={async (name) => {
            const path = join(cwd, name);
            if (shown.kind === 'folder') await mkdir.mutateAsync(path);
            else {
              await createFile.mutateAsync(path);
              nav({ file: path });
              await openFile(path);
            }
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {shown?.kind === 'rename' && (
        <NameDialog
          title={tr('Rename {v1}', { v1: nameOf(shown.path) })}
          initial={nameOf(shown.path)}
          submit={tr('Rename')}
          onSubmit={async (name) => {
            const r = await rename.mutateAsync({ path: shown.path, name });
            setTabs((ts) => ts.filter((t) => t.path !== shown.path));
            nav({ file: r.path });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {(shown?.kind === 'move' || shown?.kind === 'copy') && (
        <DestinationDialog
          verb={shown.kind === 'move' ? 'Move' : 'Copy'}
          name={nameOf(shown.path)}
          from={parentOf(shown.path)}
          onSubmit={async (to) => {
            const r = await (shown.kind === 'move' ? move : copy).mutateAsync({ path: shown.path, to });
            nav({ path: parentOf(r.path), file: r.path });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {shown?.kind === 'delete' && (
        <ConfirmDialog
          title={tr('Delete {v1}?', { v1: nameOf(shown.path) })}
          body={stat.data?.type === 'dir' ? tr('The folder and everything inside it is deleted from the server.') : tr('The file is deleted from the server. A copy is kept under Versions (files up to 10 MB).')}
          confirm={tr('Delete')}
          onConfirm={async () => {
            await del.mutateAsync(shown.path);
            setTabs((ts) => ts.filter((t) => !t.path.startsWith(shown.path)));
            nav({ file: null });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {shown?.kind === 'share' && <ShareDialog path={shown.path} name={nameOf(shown.path)} onClose={() => setDialog(null)} />}
    </section>
  );
}
