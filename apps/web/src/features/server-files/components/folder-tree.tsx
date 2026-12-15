// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown, ChevronRight, Folder, HardDrive } from 'lucide-react';
import { useState } from 'react';
import { useFolder, useRoots } from '../api/queries';
import { t } from '@/lib/i18n';

function Node({ path, name, depth, current, onOpen, expanded, toggle }: { path: string; name: string; depth: number; current: string; onOpen: (p: string) => void; expanded: Set<string>; toggle: (p: string) => void }) {
  const open = expanded.has(path);
  const children = useFolder(open ? path : null);
  const dirs = (children.data ?? []).filter((e) => e.type === 'dir');
  const active = current === path;
  return (
    <li>
      <div className={`flex h-[1.4rem] items-center gap-[0.2rem] rounded-[0.25rem] pr-[0.3rem] text-[0.74rem] ${active ? 'bg-brand/20 text-white' : 'text-ink hover:bg-white/5'}`} style={{ paddingLeft: `${depth * 0.75 + 0.2}rem` }}>
        <button type="button" aria-label={open ? t('Collapse {name}', { name }) : t('Expand {name}', { name })} onClick={() => toggle(path)} className="text-ink-2">
          {open ? <ChevronDown className="h-[0.8rem] w-[0.8rem]" /> : <ChevronRight className="h-[0.8rem] w-[0.8rem]" />}
        </button>
        <button type="button" onClick={() => onOpen(path)} className="flex min-w-0 items-center gap-[0.35rem] truncate">
          <Folder className="h-[0.9rem] w-[0.9rem] shrink-0 fill-brand/40 text-brand-2" />
          <span className="truncate">{name}</span>
        </button>
      </div>
      {open && dirs.length > 0 && (
        <ul>
          {dirs.map((d) => (
            <Node key={d.path} path={d.path} name={d.name} depth={depth + 1} current={current} onOpen={onOpen} expanded={expanded} toggle={toggle} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** "Server Files": the allowed roots, expanded along the current path. */
export function FolderTree({ current, onOpen }: { current: string; onOpen: (p: string) => void }) {
  const roots = useRoots();
  const ancestors = current.split('/').filter(Boolean).map((_, i, a) => `/${a.slice(0, i + 1).join('/')}`);
  const [manual, setManual] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const expanded = new Set([...ancestors.filter((a) => !closed.has(a)), ...manual]);
  const toggle = (p: string) => {
    if (expanded.has(p)) {
      setManual((m) => new Set([...m].filter((x) => x !== p)));
      setClosed((c) => new Set([...c, p]));
    } else {
      setManual((m) => new Set([...m, p]));
      setClosed((c) => new Set([...c].filter((x) => x !== p)));
    }
  };
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel pt-[0.6rem]">
      <h2 className="px-[0.7rem] text-[0.92rem] font-semibold text-white">{t('Server Files')}</h2>
      <ul className="scrollbar-thin mt-[0.5rem] min-h-0 flex-1 overflow-auto px-[0.3rem] pb-[0.5rem]">
        <li className="flex h-[1.4rem] items-center gap-[0.35rem] px-[0.2rem] text-[0.74rem] text-ink-2">
          <HardDrive className="h-[0.85rem] w-[0.85rem]" /> /
        </li>
        {roots.data?.map((r) => (
          <Node key={r.path} path={r.path} name={r.path.slice(1) + (r.writable ? '' : ' (read-only)')} depth={1} current={current} onOpen={onOpen} expanded={expanded} toggle={toggle} />
        ))}
      </ul>
    </section>
  );
}
