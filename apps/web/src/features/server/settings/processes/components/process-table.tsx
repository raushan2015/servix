// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess } from '@servix/types';
import { ChevronDown, ChevronUp, Settings } from 'lucide-react';
import { Pager } from '@/features/server/settings/components/pager';
import { Panel } from '@/features/server/settings/components/panel';
import { psSize } from '@/features/server/settings/settings-format';
import type { SortKey } from '../process-filters';
import { ProcessRowMenu, type ProcessAction } from './process-row-menu';
import { t, tk } from '@/lib/i18n';

const COLS = 'grid grid-cols-[2.1rem_3.6rem_5.4rem_4rem_4.2rem_3.9rem_3.9rem_3.6rem_minmax(0,1fr)_3.1rem] max-lg:min-w-[46rem] items-center';
const HEAD: [SortKey | null, string, string?][] = [
  ['pid', 'PID'],
  ['user', tk('User')],
  ['cpuPct', tk('CPU %')],
  ['memPct', tk('MEM %')],
  ['vsz', 'VSZ'],
  ['rss', 'RSS'],
  ['state', tk('State')],
  ['command', tk('Command')],
];

const stateTone = (s: string) => (s === 'Z' ? 'text-red' : s === 'T' || s === 't' ? 'text-amber' : s === 'R' ? 'text-red' : 'text-ink');
const dotTone = (s: string) => (s === 'Z' ? 'bg-red' : s === 'T' || s === 't' ? 'bg-amber' : 'bg-green');

/** The process table: sortable columns, checkboxes for bulk actions, pages. */
export function ProcessTable(props: {
  rows: HostProcess[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  sort: SortKey;
  dir: 1 | -1;
  selected: number | null;
  checked: Set<number>;
  loading: boolean;
  canManage: boolean;
  onSort: (k: SortKey) => void;
  onPage: (p: number) => void;
  onPerPage: (n: number) => void;
  onSelect: (pid: number) => void;
  onCheck: (pids: number[], on: boolean) => void;
  onAction: (p: HostProcess, a: ProcessAction) => void;
}) {
  const { rows, total, page, pages, perPage, sort, dir, selected, checked } = props;
  const allChecked = rows.length > 0 && rows.every((r) => checked.has(r.pid));
  const from = total ? (page - 1) * perPage + 1 : 0;
  return (
    <Panel icon={Settings} title={t('Process List')} subtitle={t('List of currently running processes on the system.')} className="min-h-0">
      <div className="mx-[0.5rem] mt-[0.45rem] flex min-h-0 flex-1 flex-col">
        <div role="row" className={`${COLS} h-[1.75rem] shrink-0 pr-[0.5rem] text-[0.74rem] text-ink-2`}>
          <span className="flex justify-center">
            <input type="checkbox" aria-label={t('Select all on this page')} checked={allChecked} onChange={(e) => props.onCheck(rows.map((r) => r.pid), e.target.checked)} className="h-[0.8rem] w-[0.8rem] accent-brand-deep" />
          </span>
          {HEAD.map(([k, label]) => (
            <button key={label} type="button" onClick={() => k && props.onSort(k)} className={`flex items-center gap-[0.15rem] text-left hover:text-white ${sort === k ? 'text-white' : ''}`}>
              {t(label)}
              {sort === k && (dir === 1 ? <ChevronUp className="h-[0.7rem] w-[0.7rem]" /> : <ChevronDown className="h-[0.7rem] w-[0.7rem]" />)}
            </button>
          ))}
          <span className="text-right">{t('Actions')}</span>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {props.loading && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('Reading processes…')}</p>}
          {!props.loading && !rows.length && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('No processes match.')}</p>}
          {rows.map((p) => (
            <div
              key={p.pid}
              role="row"
              aria-selected={selected === p.pid}
              tabIndex={0}
              onClick={(e) => !(e.target as HTMLElement).closest('input,button,[role=menu]') && props.onSelect(p.pid)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && (e.preventDefault(), props.onSelect(p.pid))}
              className={`${COLS} h-[1.44rem] cursor-pointer border-t border-line-soft pr-[0.2rem] text-[0.74rem] ${selected === p.pid ? 'bg-[#0c2a55]' : 'hover:bg-white/[0.03]'}`}
            >
              <span className="flex justify-center">
                <input type="checkbox" aria-label={t('Select {pid}', { pid: p.pid })} checked={checked.has(p.pid)} onChange={(e) => props.onCheck([p.pid], e.target.checked)} className="h-[0.8rem] w-[0.8rem] accent-brand-deep" />
              </span>
              <span className="text-white">{p.pid}</span>
              <span className="truncate text-white">{p.user}</span>
              <span className="text-green">{p.cpuPct.toFixed(1)}</span>
              <span className="text-green">{p.memPct.toFixed(1)}</span>
              <span className="text-white">{psSize(p.vsz)}</span>
              <span className="text-white">{psSize(p.rss)}</span>
              <span className="flex items-center gap-[0.45rem]">
                <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${dotTone(p.state)}`} />
                <span className={stateTone(p.state)}>{p.state}</span>
              </span>
              <span className="truncate text-white" title={p.command}>
                {p.command}
              </span>
              <span className="flex justify-end">
                <ProcessRowMenu p={p} canManage={props.canManage} onAction={(a) => props.onAction(p, a)} />
              </span>
            </div>
          ))}
        </div>
        <footer className="flex h-[2.6rem] shrink-0 items-center gap-[0.8rem] border-t border-line-soft">
          <Pager page={page} pages={pages} onPage={props.onPage} />
          <span className="ml-auto text-[0.76rem] text-ink">
            {t('Showing {from}–{v2} of {total} processes', { from, v2: Math.min(total, page * perPage), total })}
          </span>
          <select aria-label={t('Per page')} value={perPage} onChange={(e) => props.onPerPage(Number(e.target.value))} className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.76rem] text-white">
            {[15, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {t('{n} per page', { n })}
              </option>
            ))}
          </select>
        </footer>
      </div>
    </Panel>
  );
}
