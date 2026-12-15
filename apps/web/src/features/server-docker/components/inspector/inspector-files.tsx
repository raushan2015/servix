// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { File, Folder, CornerLeftUp } from 'lucide-react';
import { useState } from 'react';
import { useExecContainer } from '../../api/actions/use-exec-container';
import { t } from '@/lib/i18n';

interface Entry {
  name: string;
  dir: boolean;
  size: string;
}

/** Browse the container's filesystem (runs `ls` inside it — asks for your password once). */
export function InspectorFiles({ id, name }: { id: string; name: string }) {
  const exec = useExecContainer();
  const [path, setPath] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string>();

  async function open(p: string) {
    setError(undefined);
    try {
      const r = await exec.mutateAsync({ id, name, command: `cd '${p.replace(/'/g, "'\\''")}' && ls -la` });
      if (r.exitCode) throw new Error(r.output.trim() || `exit ${r.exitCode}`);
      const list = r.output
        .split('\n')
        .slice(1)
        .map((l) => l.trim().split(/\s+/))
        .filter((f) => f.length >= 9 && f[8] !== '.' && f[8] !== '..')
        .map((f) => ({ name: f.slice(8).join(' ').replace(/ -> .*$/, ''), dir: f[0]!.startsWith('d'), size: f[4]! }));
      setEntries(list.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)));
      setPath(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not list'));
    }
  }

  if (!path) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center text-[0.8rem] text-ink-2">
        <p>{t('Browse the files inside {name}.', { name })}</p>
        <button type="button" onClick={() => void open('/')} disabled={exec.isPending} className="mt-[0.7rem] rounded-[0.4rem] bg-brand-deep px-[1rem] py-[0.45rem] text-white hover:bg-brand disabled:opacity-60">
          {exec.isPending ? t('Opening…') : t('Open file browser')}
        </button>
        {error && <p className="mt-[0.5rem] text-red">{error}</p>}
      </div>
    );
  }
  const parent = path === '/' ? null : path.replace(/\/[^/]+\/?$/, '') || '/';
  return (
    <div className="flex min-h-0 flex-1 flex-col text-[0.74rem]">
      <p className="mb-[0.35rem] truncate font-mono text-[0.7rem] text-ink-2">{path}</p>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto rounded-[0.45rem] border border-line bg-panel-2/40">
        {parent && (
          <li>
            <button type="button" onClick={() => void open(parent)} className="flex w-full items-center gap-[0.5rem] px-[0.6rem] py-[0.3rem] text-left text-ink hover:bg-white/5">
              <CornerLeftUp className="h-[0.85rem] w-[0.85rem]" /> ..
            </button>
          </li>
        )}
        {entries.map((e) => (
          <li key={e.name}>
            <button type="button" disabled={!e.dir} onClick={() => void open(`${path === '/' ? '' : path}/${e.name}`)} className="flex w-full items-center gap-[0.5rem] px-[0.6rem] py-[0.3rem] text-left text-ink hover:bg-white/5 disabled:hover:bg-transparent">
              {e.dir ? <Folder className="h-[0.85rem] w-[0.85rem] text-amber" /> : <File className="h-[0.85rem] w-[0.85rem] text-ink-2" />}
              <span className="flex-1 truncate">{e.name}</span>
              {!e.dir && <span className="text-muted">{e.size}</span>}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-[0.3rem] text-red">{error}</p>}
    </div>
  );
}
