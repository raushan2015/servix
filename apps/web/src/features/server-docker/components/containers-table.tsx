// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerItem } from '@servix/types';
import { CheckBox } from '@servix/ui';
import { ChevronLeft, ChevronRight, ExternalLink, Play, RotateCw, Square, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useIsClient } from '@/lib/use-is-client';
import { since, size, STATE_LOOK, webUiUrl } from '../docker-format';
import { ContainerRowMenu, type RowAction } from './container-row-menu';
import { ImageIcon } from './image-icon';
import { t, tk } from '@/lib/i18n';

const COLS = 'grid grid-cols-[2.2rem_minmax(0,1.35fr)_minmax(0,0.95fr)_5.6rem_3.6rem_8.2rem_6.2rem_4.8rem_6.2rem] max-lg:min-w-[55rem] items-center gap-x-[0.4rem]';
const PER_PAGE = { list: 8, grid: 6 };

export type BulkAction = 'start' | 'stop' | 'restart' | 'remove';
const BULK: [BulkAction, string, typeof Play][] = [
  ['start', tk('Start'), Play],
  ['stop', tk('Stop'), Square],
  ['restart', tk('Restart'), RotateCw],
  ['remove', tk('Remove'), Trash2],
];

const memText = (c: ContainerItem) => `${size(c.memUsed ?? 0)} / ${c.memLimit ? size(c.memLimit, 0) : '—'}`;
const memPct = (c: ContainerItem) => (c.memUsed != null && c.memLimit ? Math.min(100, (c.memUsed / c.memLimit) * 100) : 0);

/** Containers as a table or as cards, with state, selection (and actions on the selection), start/stop and a row menu. */
export function ContainersTable({
  items,
  view,
  now,
  selectedId,
  onSelect,
  onToggle,
  onAction,
  onBulk,
  busyId,
}: {
  items: ContainerItem[];
  view: 'list' | 'grid';
  now: number;
  selectedId?: string;
  onSelect: (id: string) => void;
  onToggle: (c: ContainerItem) => void;
  onAction: (c: ContainerItem, a: RowAction) => void;
  /** Runs the action on every chosen container; the selection is cleared when it resolves. */
  onBulk: (chosen: ContainerItem[], a: BulkAction) => Promise<unknown>;
  busyId?: string;
}) {
  const [page, setPage] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState(false);
  const per = PER_PAGE[view];
  const pages = Math.max(1, Math.ceil(items.length / per));
  const p = Math.min(page, pages - 1);
  const rows = items.slice(p * per, (p + 1) * per);
  const client = useIsClient();
  const host = client ? window.location.hostname : '';
  /** A newer image is out for the container: one click updates it (the row menu has it too). */
  const updateButton = (c: ContainerItem) =>
    c.update === 'available' ? (
      <button
        type="button"
        title={t('A newer image is out for {name} — update it', { name: c.name })}
        onClick={(e) => (e.stopPropagation(), onAction(c, 'update'))}
        className="shrink-0 rounded-[0.3rem] bg-brand-deep px-[0.45rem] py-[0.1rem] text-[0.62rem] font-medium text-white hover:bg-brand"
      >
        {t('Update')}
      </button>
    ) : null;
  const toggle = (id: string) => setChecked((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  // A container that was removed or filtered away is no longer part of the selection.
  const chosen = items.filter((c) => checked.has(c.id));
  const pageChosen = rows.length > 0 && rows.every((r) => checked.has(r.id));
  const togglePage = () => setChecked((s) => (pageChosen ? new Set([...s].filter((id) => !rows.some((r) => r.id === id))) : new Set([...s, ...rows.map((r) => r.id)])));
  const bulk = (a: BulkAction) => {
    setWorking(true);
    void onBulk(chosen, a)
      .then(() => setChecked(new Set()))
      .finally(() => setWorking(false));
  };

  const open = (c: ContainerItem, cls: string) => {
    const url = c.state === 'running' ? webUiUrl(c, host) : null;
    return url ? (
      <a href={url} target="_blank" rel="noreferrer" aria-label={t('Open {name} in the browser', { name: c.name })} className={`flex items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60 ${cls}`}>
        <ExternalLink className="h-[0.85rem] w-[0.85rem]" />
      </a>
    ) : null;
  };
  const power = (c: ContainerItem, cls: string) => {
    const running = c.state === 'running';
    return (
      <button
        type="button"
        disabled={busyId === c.id}
        onClick={() => onToggle(c)}
        aria-label={running ? t('Stop {name}', { name: c.name }) : t('Start {name}', { name: c.name })}
        className={`flex items-center justify-center rounded-[0.3rem] border disabled:opacity-50 ${cls} ${running ? 'border-red/40 bg-red/10 text-red' : 'border-line-strong text-white'}`}
      >
        {running ? <Square className="h-[0.75rem] w-[0.75rem] fill-red" /> : <Play className="h-[0.8rem] w-[0.8rem] fill-white" />}
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {view === 'list' ? (
        <div className="flex min-h-0 flex-1 flex-col max-lg:overflow-x-auto">
          <div className={`${COLS} h-[2.1rem] shrink-0 border-y border-line bg-panel-2/60 px-[0.8rem] text-[0.74rem] text-ink`}>
            <button type="button" aria-label={t('Select page')} onClick={togglePage}>
              <CheckBox checked={pageChosen} />
            </button>
            <span>{t('Name')}</span>
            <span>{t('Image')}</span>
            <span>{t('Status')}</span>
            <span>{t('CPU')}</span>
            <span>{t('Memory')}</span>
            <span>{t('Ports')}</span>
            <span>{t('Uptime')}</span>
            <span className="text-center">{t('Actions')}</span>
          </div>
          <ul className="min-h-0 flex-1 lg:overflow-hidden">
            {rows.map((c) => {
              const [label, text, dot] = STATE_LOOK[c.state] ?? ['Unknown', 'text-ink-2', 'bg-subtle'];
              const running = c.state === 'running';
              return (
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- row click is a mouse shortcut; the name button selects for keyboard users
                <li
                  key={c.id}
                  className={`${COLS} h-[2.93rem] cursor-pointer border-b border-line-soft px-[0.8rem] text-[0.76rem] ${selectedId === c.id ? 'bg-brand/12' : 'hover:bg-white/[0.03]'}`}
                  onClick={() => onSelect(c.id)}
                >
                  <button type="button" aria-label={t('Select {name}', { name: c.name })} onClick={(e) => (e.stopPropagation(), toggle(c.id))}>
                    <CheckBox checked={checked.has(c.id)} />
                  </button>
                  <span className="flex min-w-0 flex-nowrap items-center gap-[0.6rem]">
                    <ImageIcon image={c.image} size="1.65rem" />
                    <span className="min-w-0 leading-[1rem]">
                      <button type="button" onClick={() => onSelect(c.id)} className="block max-w-full truncate text-left text-white">
                        {c.name}
                      </button>
                      <span className="block truncate text-[0.66rem] text-ink-2">{c.description}</span>
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-nowrap items-center gap-[0.35rem]">
                    <span className="truncate text-ink-2" title={c.image}>
                      {c.image}
                    </span>
                    {updateButton(c)}
                  </span>
                  <span className={`flex flex-nowrap items-center gap-[0.35rem] ${text}`}>
                    <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${dot}`} /> {label}
                  </span>
                  <span className="text-ink">{c.cpuPct == null ? '0%' : `${c.cpuPct}%`}</span>
                  <span>
                    <span className="block text-[0.7rem] text-ink">{memText(c)}</span>
                    <span className="mt-[0.2rem] block h-[0.3rem] w-[5.6rem] rounded-full bg-[#1d2f4a]">
                      <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(memPct(c), running ? 2 : 0)}%` }} />
                    </span>
                  </span>
                  <span className="truncate text-[0.72rem] leading-[0.95rem] text-ink" title={c.ports.join(', ')}>
                    {c.ports.slice(0, 2).map((x) => (
                      <span key={x} className="block truncate">
                        {x}
                      </span>
                    ))}
                    {!c.ports.length && '—'}
                  </span>
                  <span className="text-ink">{running ? since(c.startedAt, now) : '-'}</span>
                  <span className="flex flex-nowrap items-center justify-center gap-[0.4rem]" onClick={(e) => e.stopPropagation()} role="presentation">
                    {open(c, 'h-[1.7rem] w-[1.7rem]') ?? <span className="w-[1.7rem]" />}
                    {power(c, 'h-[1.7rem] w-[1.7rem]')}
                    <ContainerRowMenu c={c} onAction={(a) => onAction(c, a)} />
                  </span>
                </li>
              );
            })}
            {!items.length && <li className="py-[2rem] text-center text-[0.84rem] text-ink-2">{t('No containers match.')}</li>}
          </ul>
        </div>
      ) : (
        <ul className="grid min-h-0 flex-1 grid-cols-1 content-start gap-[0.6rem] border-t border-line p-[0.8rem] sm:grid-cols-2 lg:grid-cols-3 lg:overflow-hidden">
          {rows.map((c) => {
            const [label, text, dot] = STATE_LOOK[c.state] ?? ['Unknown', 'text-ink-2', 'bg-subtle'];
            const running = c.state === 'running';
            return (
              <li key={c.id} className={`min-w-0 rounded-[0.5rem] border p-[0.7rem] ${selectedId === c.id ? 'border-brand bg-brand/10' : 'border-line bg-panel-2/50'}`}>
                <div className="flex flex-nowrap items-center gap-[0.6rem]">
                  <button type="button" aria-label={t('Select {name}', { name: c.name })} onClick={() => toggle(c.id)} className="shrink-0">
                    <CheckBox checked={checked.has(c.id)} />
                  </button>
                  <button type="button" onClick={() => onSelect(c.id)} className="flex min-w-0 flex-1 flex-nowrap items-center gap-[0.6rem] text-left">
                    <ImageIcon image={c.image} size="2rem" />
                    <span className="min-w-0 flex-1 leading-[1.05rem]">
                      <span className="block truncate text-[0.84rem] text-white">{c.name}</span>
                      <span className="block truncate text-[0.68rem] text-ink-2">{c.description}</span>
                    </span>
                  </button>
                  <span className={`flex shrink-0 flex-nowrap items-center gap-[0.3rem] text-[0.7rem] ${text}`}>
                    <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {label}
                  </span>
                </div>
                <p className="mt-[0.5rem] flex min-w-0 flex-nowrap items-center gap-[0.35rem] text-[0.7rem] text-ink-2">
                  <span className="truncate" title={c.image}>
                    {c.image}
                  </span>
                  {updateButton(c)}
                </p>
                <div className="mt-[0.4rem] grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[0.6rem] text-[0.7rem] text-ink">
                  <span className="whitespace-nowrap">{t('CPU')} {c.cpuPct == null ? '0%' : `${c.cpuPct}%`}</span>
                  <span className="min-w-0">
                    <span className="block truncate">{memText(c)}</span>
                    <span className="mt-[0.15rem] block h-[0.3rem] rounded-full bg-[#1d2f4a]">
                      <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(memPct(c), running ? 2 : 0)}%` }} />
                    </span>
                  </span>
                </div>
                <div className="mt-[0.55rem] flex flex-nowrap items-center gap-[0.4rem] text-[0.7rem] text-ink-2">
                  <span className="mr-auto min-w-0 truncate" title={c.ports.join(', ')}>
                    {running ? since(c.startedAt, now) : c.status || '—'}
                    {c.ports.length > 0 && ` · ${c.ports.slice(0, 2).join(', ')}`}
                  </span>
                  {open(c, 'h-[1.9rem] w-[1.9rem] shrink-0')}
                  {power(c, 'h-[1.9rem] w-[1.9rem] shrink-0')}
                  <ContainerRowMenu c={c} onAction={(a) => onAction(c, a)} className="flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60" />
                </div>
              </li>
            );
          })}
          {!items.length && <li className="col-span-full py-[2rem] text-center text-[0.84rem] text-ink-2">{t('No containers match.')}</li>}
        </ul>
      )}
      <div className="flex min-h-[2.6rem] shrink-0 items-center gap-y-[0.4rem] px-[0.9rem] text-[0.76rem] text-ink-2 max-lg:py-[0.5rem]">
        {chosen.length > 0 ? (
          <span className="flex items-center gap-[0.4rem] text-ink">
            {chosen.length} {t('selected')}
            {BULK.map(([a, label, Icon]) => (
              <button key={a} type="button" disabled={working} onClick={() => bulk(a)} className={`flex h-[1.8rem] items-center gap-[0.3rem] rounded-[0.3rem] border px-[0.55rem] text-[0.72rem] disabled:opacity-50 ${a === 'remove' ? 'border-red/40 text-red hover:bg-red/10' : 'border-line-strong text-ink hover:border-brand/60'}`}>
                <Icon className="h-[0.75rem] w-[0.75rem]" /> {t(label)}
              </button>
            ))}
            <button type="button" aria-label={t('Clear selection')} onClick={() => setChecked(new Set())} className="flex h-[1.8rem] w-[1.8rem] items-center justify-center text-ink-2 hover:text-white">
              <X className="h-[0.9rem] w-[0.9rem]" />
            </button>
          </span>
        ) : (
          <span>
            {t('Showing')} {items.length ? p * per + 1 : 0}-{Math.min(items.length, (p + 1) * per)} {t('of')} {items.length} {t('containers')}
          </span>
        )}
        <span className="ml-auto flex items-center gap-[0.4rem]">
          <button type="button" aria-label={t('Previous page')} disabled={p === 0} onClick={() => setPage(p - 1)} className="p-[0.3rem] disabled:opacity-40">
            <ChevronLeft className="h-[1rem] w-[1rem]" />
          </button>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" onClick={() => setPage(i)} className={`h-[1.8rem] w-[1.8rem] rounded-[0.3rem] text-[0.78rem] ${i === p ? 'bg-brand-deep text-white' : 'text-ink hover:bg-white/5'}`}>
              {i + 1}
            </button>
          ))}
          <button type="button" aria-label={t('Next page')} disabled={p >= pages - 1} onClick={() => setPage(p + 1)} className="p-[0.3rem] disabled:opacity-40">
            <ChevronRight className="h-[1rem] w-[1rem]" />
          </button>
          <span className="ml-[0.6rem] rounded-[0.3rem] border border-line-strong px-[0.6rem] py-[0.25rem] text-ink">{t('{per} per page', { per })}</span>
        </span>
      </div>
    </div>
  );
}
