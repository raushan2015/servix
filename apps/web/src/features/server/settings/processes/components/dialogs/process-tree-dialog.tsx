// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess } from '@servix/types';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';

interface Node {
  p: HostProcess;
  children: Node[];
}

/** Parent → child tree of every process (like pstree), kernel threads optional. */
export function ProcessTreeDialog({ processes, onSelect, onClose }: { processes: HostProcess[]; onSelect: (pid: number) => void; onClose: () => void }) {
  const [kernel, setKernel] = useState(false);
  const roots = useMemo(() => {
    const list = processes.filter((p) => kernel || !p.kernelThread);
    const byPid = new Map(list.map((p) => [p.pid, { p, children: [] as Node[] }]));
    const out: Node[] = [];
    for (const n of byPid.values()) {
      const parent = byPid.get(n.p.ppid);
      if (parent && parent !== n) parent.children.push(n);
      else out.push(n);
    }
    const sort = (ns: Node[]) => {
      ns.sort((a, b) => a.p.pid - b.p.pid);
      ns.forEach((c) => sort(c.children));
    };
    sort(out);
    return out;
  }, [processes, kernel]);
  const render = (n: Node, depth: number): React.ReactNode => (
    <li key={n.p.pid}>
      <button type="button" onClick={() => (onSelect(n.p.pid), onClose())} className="flex w-full items-center gap-[0.5rem] rounded-[0.25rem] py-[0.08rem] text-left hover:bg-white/5" style={{ paddingLeft: `${depth * 1.1}rem` }}>
        <span className="text-ink-2">{depth ? '└' : '•'}</span>
        <span className="w-[3.2rem] text-brand-2">{n.p.pid}</span>
        <span className="text-white">{n.p.name}</span>
        <span className="truncate text-ink-2">{n.p.user}</span>
      </button>
      {n.children.length > 0 && <ul>{n.children.map((c) => render(c, depth + 1))}</ul>}
    </li>
  );
  return (
    <Dialog title={t('Process Tree')} subtitle={t('{length} processes', { length: processes.length })} width="44rem" onClose={onClose}>
      <label className="mb-[0.6rem] flex items-center gap-[0.5rem] text-[0.8rem] text-ink">
        <input type="checkbox" checked={kernel} onChange={(e) => setKernel(e.target.checked)} /> {t('Show kernel threads')}
      </label>
      <ul className="scrollbar-thin h-[26rem] overflow-y-auto rounded-[0.4rem] border border-line-strong bg-[#030c19] p-[0.5rem] font-mono text-[0.74rem]">{roots.map((r) => render(r, 0))}</ul>
    </Dialog>
  );
}
