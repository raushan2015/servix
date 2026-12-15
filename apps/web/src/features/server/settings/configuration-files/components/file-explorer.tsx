// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState, useEffect } from 'react';
import { Search, Folder, File as FileIcon, RefreshCw, ChevronRight, ChevronDown } from 'lucide-react';
import type { ConfigDirEntry } from '@servix/types';
import { useServerApi } from '@/lib/use-server-api';
import { t as tr } from '@/lib/i18n';

type TreeNodeProps = {
  node: ConfigDirEntry;
  level: number;
  onSelectFile: (path: string) => void;
  refreshKey: number;
};

function TreeNode({ node, level, onSelectFile, refreshKey }: TreeNodeProps) {
  const { activeId, api: serverApi } = useServerApi();
  const [expanded, setExpanded] = useState(level === 0);
  const [children, setChildren] = useState<ConfigDirEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (expanded && node.dir) {
      setLoading(true);
      setError('');
      serverApi<ConfigDirEntry[]>(`/server/config-files/list?path=${encodeURIComponent(node.path)}`)
        // Folders first, then by name.
        .then((data) => setChildren([...data].sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))))
        .catch((e: Error) => setError(e.message || tr('Could not read this folder')))
        .finally(() => setLoading(false));
    }
  }, [expanded, node.path, node.dir, refreshKey, activeId, serverApi]);

  const handleClick = () => {
    if (node.dir) {
      setExpanded(!expanded);
    } else {
      onSelectFile(node.path);
    }
  };

  return (
    <div>
      <div 
        className="flex items-center gap-2 px-2 py-1.5 hover:bg-white/5 rounded cursor-pointer text-sm text-ink-1 hover:text-white transition-colors group"
        style={{ paddingLeft: `${level * 12 + 8}px` }}
        onClick={handleClick}
      >
        {node.dir ? (
          expanded ? <ChevronDown className="w-3.5 h-3.5 text-ink-3" /> : <ChevronRight className="w-3.5 h-3.5 text-ink-3" />
        ) : (
          <span className="w-3.5 h-3.5" />
        )}
        
        {node.dir ? (
          <Folder className="w-4 h-4 text-brand group-hover:text-brand-light" fill="currentColor" fillOpacity={0.2} />
        ) : (
          <FileIcon className="w-4 h-4 text-ink-3 group-hover:text-ink-2" />
        )}
        <span className="truncate">{node.name}</span>
      </div>
      
      {expanded && node.dir && (
        <div className="flex flex-col">
          {loading && !children.length && <div className="px-8 py-1 text-xs text-ink-3">{tr('Loading...')}</div>}
          {error && <div className="px-8 py-1 text-xs text-red">{error}</div>}
          {children.map(child => (
            <TreeNode key={child.path} node={child} level={level + 1} onSelectFile={onSelectFile} refreshKey={refreshKey} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The server's real /etc as a tree, with a name search across the whole folder. */
export function FileExplorer({ onSelectFile, refreshKey, onRefresh }: { onSelectFile: (path: string) => void; refreshKey: number; onRefresh: () => void }) {
  const { activeId, api: serverApi } = useServerApi();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ConfigDirEntry[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  // Search runs on the server (find under /etc) a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    if (query.length < 2) {
      setHits(null);
      setError('');
      return;
    }
    let alive = true;
    setSearching(true);
    setError('');
    serverApi<ConfigDirEntry[]>(`/server/config-files/search?q=${encodeURIComponent(query)}`)
      .then((r) => alive && setHits(r))
      .catch((e: Error) => alive && (setHits([]), setError(e.message || tr('Search failed'))))
      .finally(() => alive && setSearching(false));
    return () => {
      alive = false;
    };
  }, [query, refreshKey, activeId, serverApi]);

  return (
    <div className="flex w-[280px] flex-shrink-0 flex-col overflow-hidden rounded-lg border border-line bg-[#020a14] max-lg:max-h-[24rem] max-lg:w-full">
      <div className="flex items-center justify-between border-b border-line p-3">
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <FileIcon className="h-4 w-4 text-brand" /> {tr('File Explorer')}
        </div>
        <button type="button" aria-label={tr('Reload folders')} onClick={onRefresh} className="rounded p-1 text-ink-3 hover:bg-white/5 hover:text-white">
          <RefreshCw className={`h-3.5 w-3.5 ${searching ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="border-b border-line p-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Search files and folders...')} className="w-full rounded-lg border border-line-strong bg-black py-1.5 pr-3 pl-9 text-xs text-white placeholder:text-ink-3 focus:border-brand focus:outline-none" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {hits ? (
          <>
            {error && <p className="px-2 py-1 text-xs text-red">{error}</p>}
            {!error && !hits.length && !searching && <p className="px-2 py-1 text-xs text-ink-3">{tr('Nothing under /etc matches “{query}”.', { query })}</p>}
            {hits
              .filter((h) => !h.dir)
              .map((h) => (
                <button key={h.path} type="button" onClick={() => onSelectFile(h.path)} title={h.path} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-ink-1 hover:bg-white/5 hover:text-white">
                  <FileIcon className="h-3.5 w-3.5 shrink-0 text-ink-3" />
                  <span className="truncate font-mono">{h.path.replace(/^\/etc\//, '')}</span>
                </button>
              ))}
          </>
        ) : (
          <TreeNode node={{ name: 'etc', path: '/etc', size: 0, modifiedAt: '', dir: true }} level={0} onSelectFile={onSelectFile} refreshKey={refreshKey} />
        )}
      </div>
    </div>
  );
}
