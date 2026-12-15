// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { CheckBox } from '@servix/ui';
import { ChevronLeft, ChevronRight, Play, Power, RotateCw, X, Zap } from 'lucide-react';
import { useState } from 'react';
import { pct, since, size, STATE_LOOK } from '../vm-format';
import { OsMark, OsTile } from './os-icon';
import { VmActions, type VmPrimary } from './vm-actions';
import type { VmRowAction } from './vm-row-menu';
import { t, tk } from '@/lib/i18n';

const COLS =
  'grid grid-cols-[1.6rem_minmax(0,1fr)_2.2rem_5rem_2.8rem_6.3rem_6.3rem_5.6rem_4.2rem_6.3rem] max-lg:min-w-[52rem] items-center gap-x-[0.3rem]';
const PER_PAGE = 8;

export type VmBulkAction = 'start' | 'shutdown' | 'reboot' | 'force-off';
const BULK: [VmBulkAction, string, typeof Play][] = [
  ['start', tk('Start'), Play],
  ['shutdown', tk('Shut down'), Power],
  ['reboot', tk('Reboot'), RotateCw],
  ['force-off', tk('Force off'), Zap],
];

function Bar({ value, text }: { value: number; text: string }) {
  return (
    <span>
      <span className="block truncate text-[0.7rem] text-ink">{text}</span>
      <span className="mt-[0.2rem] block h-[0.35rem] w-[5.4rem] rounded-full bg-[#1d2f4a]">
        <span className="block h-full rounded-full bg-[#1e8bff]" style={{ width: `${value}%` }} />
      </span>
    </span>
  );
}

const memText = (v: VmItem) =>
  `${v.memUsed != null ? size(v.memUsed) : '0 GB'} / ${size(v.memMax, 0)}`;
const diskText = (v: VmItem) => `${size(v.diskUsed ?? 0, 0)} / ${size(v.diskCapacity ?? 0, 0)}`;

/** VM list (list or card grid) with selection (and actions on the selection), start/stop and the row menu. */
export function VmsTable({
  items,
  view,
  now,
  selected,
  onSelect,
  onPrimary,
  onAction,
  onBulk,
  busy,
}: {
  items: VmItem[];
  view: 'list' | 'grid';
  now: number;
  selected?: string;
  onSelect: (name: string) => void;
  onPrimary: (vm: VmItem, a: VmPrimary) => void;
  onAction: (vm: VmItem, a: VmRowAction) => void;
  /** Runs the action on every chosen VM; the selection is cleared when it resolves. */
  onBulk: (chosen: VmItem[], a: VmBulkAction) => Promise<unknown>;
  busy?: string;
}) {
  const [page, setPage] = useState(0);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const per = view === 'grid' ? 6 : PER_PAGE;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const p = Math.min(page, pages - 1);
  const rows = items.slice(p * per, (p + 1) * per);
  const toggle = (n: string) =>
    setChecked((s) => (s.has(n) ? new Set([...s].filter((x) => x !== n)) : new Set([...s, n])));
  const [working, setWorking] = useState(false);
  // A VM that was deleted or filtered away is no longer part of the selection.
  const chosen = items.filter((v) => checked.has(v.name));
  const pageChosen = rows.length > 0 && rows.every((r) => checked.has(r.name));
  const togglePage = () =>
    setChecked((s) =>
      pageChosen
        ? new Set([...s].filter((n) => !rows.some((r) => r.name === n)))
        : new Set([...s, ...rows.map((r) => r.name)]),
    );
  const bulk = (a: VmBulkAction) => {
    setWorking(true);
    void onBulk(chosen, a)
      .then(() => setChecked(new Set()))
      .finally(() => setWorking(false));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {view === 'list' ? (
        <div className="flex min-h-0 flex-1 flex-col max-lg:overflow-x-auto">
          <div
            className={`${COLS} h-[2.1rem] shrink-0 border-y border-line bg-panel-2/60 px-[0.7rem] text-[0.74rem] text-ink`}
          >
            <button type="button" aria-label={t('Select page')} onClick={togglePage}>
              <CheckBox checked={pageChosen} />
            </button>
            <span>{t('Name')}</span>
            <span>{t('OS')}</span>
            <span>{t('Status')}</span>
            <span>{t('CPU')}</span>
            <span>{t('Memory')}</span>
            <span>{t('Storage')}</span>
            <span>{t('IP Address')}</span>
            <span>{t('Uptime')}</span>
            <span className="text-center">{t('Actions')}</span>
          </div>
          <ul className="min-h-0 flex-1 lg:overflow-hidden">
            {rows.map((v) => {
              const [label, text, dot] = STATE_LOOK[v.state] ?? STATE_LOOK.other!;
              const on = v.state === 'running';
              return (
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- row click is a mouse shortcut; the name button selects for keyboard users
                <li
                  key={v.name}
                  className={`${COLS} h-[2.66rem] cursor-pointer border-b border-line-soft px-[0.7rem] text-[0.76rem] ${selected === v.name ? 'bg-brand/15 shadow-[inset_3px_0_0_#1e6bff]' : 'hover:bg-white/[0.03]'}`}
                  onClick={() => onSelect(v.name)}
                >
                  <button
                    type="button"
                    aria-label={t('Select {name}', { name: v.name })}
                    onClick={(e) => (e.stopPropagation(), toggle(v.name))}
                  >
                    <CheckBox checked={checked.has(v.name)} />
                  </button>
                  <span className="flex min-w-0 flex-nowrap items-center gap-[0.6rem]">
                    <OsTile family={v.osFamily} size="1.6rem" />
                    <span className="min-w-0 leading-[0.95rem]">
                      <button
                        type="button"
                        onClick={() => onSelect(v.name)}
                        className="block max-w-full truncate text-left text-white"
                      >
                        {v.name}
                      </button>
                      <span className="block truncate text-[0.64rem] text-ink-2">
                        {v.description || v.os || '—'}
                      </span>
                    </span>
                  </span>
                  <span title={v.os ?? undefined}>
                    <OsMark family={v.osFamily} size="1.35rem" />
                  </span>
                  <span className={`flex flex-nowrap items-center gap-[0.35rem] ${text}`}>
                    <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${dot}`} /> {label}
                  </span>
                  <span className="text-ink">{on ? `${Math.round(v.cpuPct ?? 0)}%` : '0%'}</span>
                  <Bar value={on ? pct(v.memUsed, v.memMax) : 0} text={memText(v)} />
                  <Bar value={pct(v.diskUsed, v.diskCapacity)} text={diskText(v)} />
                  <span className="truncate text-ink">{v.ip ?? '-'}</span>
                  <span className="text-ink">{on ? since(v.startedAt, now) : '-'}</span>
                  <span onClick={(e) => e.stopPropagation()} role="presentation">
                    <VmActions
                      vm={v}
                      busy={busy === v.name}
                      onPrimary={(a) => onPrimary(v, a)}
                      onAction={(a) => onAction(v, a)}
                    />
                  </span>
                </li>
              );
            })}
            {!items.length && (
              <li className="py-[2rem] text-center text-[0.84rem] text-ink-2">
                {t('No virtual machines match.')}
              </li>
            )}
          </ul>
        </div>
      ) : (
        <ul className="grid min-h-0 flex-1 grid-cols-1 content-start gap-[0.6rem] border-t border-line p-[0.8rem] sm:grid-cols-2 lg:grid-cols-3 lg:overflow-hidden">
          {rows.map((v) => {
            const [label, text, dot] = STATE_LOOK[v.state] ?? STATE_LOOK.other!;
            return (
              <li
                key={v.name}
                className={`min-w-0 rounded-[0.5rem] border p-[0.7rem] ${selected === v.name ? 'border-brand bg-brand/10' : 'border-line bg-panel-2/50'}`}
              >
                <div className="flex flex-nowrap items-center gap-[0.6rem]">
                  <button
                    type="button"
                    aria-label={t('Select {name}', { name: v.name })}
                    onClick={() => toggle(v.name)}
                    className="shrink-0"
                  >
                    <CheckBox checked={checked.has(v.name)} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelect(v.name)}
                    className="flex min-w-0 flex-1 flex-nowrap items-center gap-[0.6rem] text-left"
                  >
                    <OsTile family={v.osFamily} size="2rem" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.84rem] text-white">{v.name}</span>
                      <span className={`flex items-center gap-[0.3rem] text-[0.7rem] ${text}`}>
                        <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {label}
                      </span>
                    </span>
                  </button>
                </div>
                <div className="mt-[0.6rem] grid grid-cols-2 gap-[0.5rem]">
                  <Bar value={pct(v.memUsed, v.memMax)} text={memText(v)} />
                  <Bar value={pct(v.diskUsed, v.diskCapacity)} text={diskText(v)} />
                </div>
                <div className="mt-[0.6rem] flex flex-nowrap items-center gap-[0.4rem] text-[0.72rem] text-ink-2">
                  <span className="mr-auto min-w-0 truncate">
                    {v.vcpus} {t('vCPU ·')} {v.ip ?? t('no IP')}
                  </span>
                  <VmActions
                    vm={v}
                    busy={busy === v.name}
                    onPrimary={(a) => onPrimary(v, a)}
                    onAction={(a) => onAction(v, a)}
                  />
                </div>
              </li>
            );
          })}
          {!items.length && (
            <li className="col-span-full py-[2rem] text-center text-[0.84rem] text-ink-2">
              {t('No virtual machines match.')}
            </li>
          )}
        </ul>
      )}
      <div className="flex min-h-[2.7rem] shrink-0 items-center gap-y-[0.4rem] px-[0.9rem] text-[0.76rem] text-ink-2 max-lg:py-[0.5rem]">
        {chosen.length > 0 ? (
          <span className="flex items-center gap-[0.4rem] text-ink">
            {chosen.length} {t('selected')}
            {BULK.map(([a, label, Icon]) => (
              <button
                key={a}
                type="button"
                disabled={working}
                onClick={() => bulk(a)}
                className={`flex h-[1.8rem] items-center gap-[0.3rem] rounded-[0.3rem] border px-[0.55rem] text-[0.72rem] disabled:opacity-50 ${a === 'force-off' ? 'border-red/40 text-red hover:bg-red/10' : 'border-line-strong text-ink hover:border-brand/60'}`}
              >
                <Icon className="h-[0.75rem] w-[0.75rem]" /> {t(label)}
              </button>
            ))}
            <button
              type="button"
              aria-label={t('Clear selection')}
              onClick={() => setChecked(new Set())}
              className="flex h-[1.8rem] w-[1.8rem] items-center justify-center text-ink-2 hover:text-white"
            >
              <X className="h-[0.9rem] w-[0.9rem]" />
            </button>
          </span>
        ) : (
          <span>
            {t('Showing')} {items.length ? p * per + 1 : 0}-{Math.min(items.length, (p + 1) * per)} {t('of')}{' '}
            {items.length} {t('virtual machines')}
          </span>
        )}
        <span className="ml-auto flex items-center gap-[0.4rem]">
          <button
            type="button"
            aria-label={t('Previous page')}
            disabled={p === 0}
            onClick={() => setPage(p - 1)}
            className="p-[0.3rem] disabled:opacity-40"
          >
            <ChevronLeft className="h-[1rem] w-[1rem]" />
          </button>
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPage(i)}
              className={`h-[1.8rem] w-[1.8rem] rounded-[0.3rem] text-[0.78rem] ${i === p ? 'bg-brand-deep text-white' : 'text-ink hover:bg-white/5'}`}
            >
              {i + 1}
            </button>
          ))}
          <button
            type="button"
            aria-label={t('Next page')}
            disabled={p >= pages - 1}
            onClick={() => setPage(p + 1)}
            className="p-[0.3rem] disabled:opacity-40"
          >
            <ChevronRight className="h-[1rem] w-[1rem]" />
          </button>
          <span className="ml-[0.6rem] rounded-[0.3rem] border border-line-strong px-[0.7rem] py-[0.3rem] text-ink">
            {t('{per} per page', { per })}
          </span>
        </span>
      </div>
    </div>
  );
}
