// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostService, InitSystem } from '@servix/types';
import { FileCog, Play, Plus, RefreshCw, RotateCw, Search, Server, Square } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Pager } from '../../components/pager';
import { Panel } from '../../components/panel';
import { Badge, StatusDot } from '../../components/status-dot';
import { STARTUP, STATE } from '../services-format';
import { ServiceRowMenu, type ServiceMenuAction } from './service-row-menu';
import { t } from '@/lib/i18n';

export type ServiceRowAction = 'start' | 'stop' | 'restart' | ServiceMenuAction;
type Kind = 'all' | 'custom' | 'core';

const select = 'h-[1.85rem] min-w-0 rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.72rem] text-white';
const iconBtn = 'flex h-[1.3rem] w-[1.55rem] items-center justify-center rounded-[0.25rem] border disabled:cursor-not-allowed disabled:opacity-35';

/** Service List: search, filters, table with start/stop/restart and a menu, pages. */
export function ServiceListCard({
  services,
  init,
  selected,
  canManage,
  refreshing,
  onSelect,
  onAction,
  onBulk,
  onRefresh,
  onReloadUnits,
  onCustom,
}: {
  services: HostService[];
  init: InitSystem | null;
  selected: string | null;
  canManage: boolean;
  refreshing: boolean;
  onSelect: (name: string) => void;
  onAction: (s: HostService, a: ServiceRowAction) => void;
  onBulk: (names: string[], a: 'start' | 'stop' | 'restart') => void;
  onRefresh: () => void;
  onReloadUnits: () => void;
  onCustom: () => void;
}) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [state, setState] = useState('');
  const [startup, setStartup] = useState('');
  const [page, setPage] = useState(1);
  const [per, setPer] = useState(15);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const ofKind = (k: Kind) => services.filter((s) => (k === 'all' ? true : k === 'custom' ? s.custom : s.protected));
  const rows = ofKind(kind)
    .filter((s) => !state || s.state === state)
    .filter((s) => !startup || s.startup === startup)
    .filter((s) => !q || `${s.name} ${s.description}`.toLowerCase().includes(q.toLowerCase()));
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const cur = Math.min(page, pages);
  const shown = rows.slice((cur - 1) * per, cur * per);
  const allChecked = shown.length > 0 && shown.every((s) => checked.has(s.name));
  const toggle = (n: string) => setChecked((c) => (c.has(n) ? new Set([...c].filter((x) => x !== n)) : new Set([...c, n])));
  const bulk = (a: 'start' | 'stop' | 'restart') => (onBulk([...checked], a), setChecked(new Set()));
  const reset = <T,>(set: (v: T) => void) => (v: T) => (set(v), setPage(1));

  return (
    <Panel
      icon={Server}
      title={t('Service List')}
      subtitle={t('View and manage all {v1} services on your server.', { v1: init === 'systemd' ? 'systemd' : init === 'openrc' ? 'OpenRC' : 'init' })}
      tight
      actions={
        <>
          <Btn size="md" aria-label={t('Refresh')} title={t('Refresh')} onClick={onRefresh} icon={<RefreshCw className={`h-[0.95rem] w-[0.95rem] ${refreshing ? 'animate-spin' : ''}`} />} className="w-[2.3rem] px-0" />
          {init === 'systemd' && (
            <Btn size="md" disabled={!canManage} title={t('systemctl daemon-reload: pick up changed unit files')} onClick={onReloadUnits} icon={<FileCog className="h-[0.9rem] w-[0.9rem]" />}>
              {t('Reload Services')}
            </Btn>
          )}
          <Btn size="md" variant="primary" disabled={!canManage || init !== 'systemd'} title={init === 'systemd' ? undefined : t('Custom services are created as systemd units')} onClick={onCustom} icon={<Plus className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Custom Service')}
          </Btn>
        </>
      }
    >
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_8.4rem_7.4rem_8.9rem] max-lg:min-w-[33rem] gap-[0.55rem] px-[0.55rem] pt-[0.6rem]">
        <label className="flex h-[1.85rem] min-w-0 items-center gap-[0.45rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem]">
          <Search className="h-[0.85rem] w-[0.85rem] shrink-0 text-ink-2" />
          <input aria-label={t('Search services')} value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder={t('Search services by name, description...')} className="min-w-0 flex-1 bg-transparent text-[0.72rem] text-white outline-none placeholder:text-subtle" />
        </label>
        <select aria-label={t('Service kind')} value={kind} onChange={(e) => reset(setKind)(e.target.value as Kind)} className={select}>
          <option value="all">{t('All Services ({length})', { length: services.length })}</option>
          <option value="custom">{t('Custom ({length})', { length: ofKind('custom').length })}</option>
          <option value="core">{t('Core ({length})', { length: ofKind('core').length })}</option>
        </select>
        <select aria-label={t('Status')} value={state} onChange={(e) => reset(setState)(e.target.value)} className={select}>
          <option value="">{t('All Status')}</option>
          {(['running', 'stopped', 'failed', 'exited'] as const).map((v) => (
            <option key={v} value={v}>
              {STATE[v][0]}
            </option>
          ))}
        </select>
        <select aria-label={t('Startup type')} value={startup} onChange={(e) => reset(setStartup)(e.target.value)} className={select}>
          <option value="">{t('All Startup Type')}</option>
          {(['enabled', 'disabled', 'static', 'masked'] as const).map((v) => (
            <option key={v} value={v}>
              {STARTUP[v][0]}
            </option>
          ))}
        </select>
      </div>
      <div className="mx-[0.55rem] mt-[0.45rem] min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-left text-[0.7rem]">
          <colgroup>
            <col className="w-[2.2rem]" />
            <col className="w-[7.6rem]" />
            <col />
            <col className="w-[5.3rem]" />
            <col className="w-[6.4rem]" />
            <col className="w-[8.2rem]" />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-panel text-ink-2">
            <tr className="h-[1.75rem] border-b border-line">
              <th className="pl-[0.45rem]">
                <input type="checkbox" aria-label={t('Select all shown')} checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set([...checked, ...shown.map((s) => s.name)]))} className="h-[0.8rem] w-[0.8rem] accent-brand" />
              </th>
              <th className="font-normal">{t('Service Name')}</th>
              <th className="font-normal">{t('Description')}</th>
              <th className="font-normal">{t('Status')}</th>
              <th className="font-normal">{t('Startup Type')}</th>
              <th className="pr-[0.4rem] text-right font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s, i) => (
              <tr key={s.unit} onClick={() => onSelect(s.name)} className={`h-[1.6rem] cursor-pointer border-b border-line/50 text-ink ${selected === s.name ? 'bg-brand/15' : 'hover:bg-white/[0.03]'}`}>
                <td className="pl-[0.45rem]" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={t('Select {name}', { name: s.name })} checked={checked.has(s.name)} onChange={() => toggle(s.name)} className="h-[0.8rem] w-[0.8rem] accent-brand" />
                </td>
                <td className="truncate text-white" title={s.unit}>
                  {s.name}
                </td>
                <td className="truncate pr-[0.5rem]" title={s.description}>
                  {s.description || '-'}
                </td>
                <td>
                  <StatusDot tone={STATE[s.state][1]}>{STATE[s.state][0]}</StatusDot>
                </td>
                <td>
                  <Badge tone={STARTUP[s.startup][1]} solid>
                    {STARTUP[s.startup][0]}
                  </Badge>
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <span className="flex items-center justify-end gap-[0.3rem] pr-[0.2rem]">
                    <button type="button" aria-label={t('Start {name}', { name: s.name })} title={t('Start')} disabled={!canManage || s.state === 'running'} onClick={() => onAction(s, 'start')} className={`${iconBtn} border-green/40 bg-green/15 text-green`}>
                      <Play className="h-[0.7rem] w-[0.7rem]" fill="currentColor" />
                    </button>
                    <button type="button" aria-label={t('Stop {name}', { name: s.name })} title={s.protected ? t('Keeps the server or Servix running') : t('Stop')} disabled={!canManage || s.protected || s.state !== 'running'} onClick={() => onAction(s, 'stop')} className={`${iconBtn} border-red/50 bg-[#5a1422] text-[#ff8a9a]`}>
                      <Square className="h-[0.6rem] w-[0.6rem]" fill="currentColor" />
                    </button>
                    <button type="button" aria-label={t('Restart {name}', { name: s.name })} title={t('Restart')} disabled={!canManage || s.protected} onClick={() => onAction(s, 'restart')} className={`${iconBtn} border-brand/50 bg-brand/15 text-[#6cb4ff]`}>
                      <RotateCw className="h-[0.7rem] w-[0.7rem]" />
                    </button>
                    <ServiceRowMenu up={i >= 6 && i >= shown.length / 2} s={s} init={init} canManage={canManage} onAction={(a) => onAction(s, a)} />
                  </span>
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={6} className="py-[1.5rem] text-center text-ink-2">
                  {services.length ? t('No services match.') : t('Loading services…')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex h-[2.6rem] shrink-0 items-center gap-[0.6rem] px-[0.55rem]">
        {checked.size > 0 ? (
          <span className="flex items-center gap-[0.4rem] text-[0.72rem] text-ink">
            {checked.size} {t('selected')}
            <Btn size="xs" variant="success" disabled={!canManage} onClick={() => bulk('start')}>
              {t('Start')}
            </Btn>
            <Btn size="xs" variant="danger" disabled={!canManage} onClick={() => bulk('stop')}>
              {t('Stop')}
            </Btn>
            <Btn size="xs" disabled={!canManage} onClick={() => bulk('restart')}>
              {t('Restart')}
            </Btn>
            <Btn size="xs" variant="ghost" onClick={() => setChecked(new Set())}>
              {t('Clear')}
            </Btn>
          </span>
        ) : (
          <Pager page={cur} pages={pages} onPage={setPage} />
        )}
        <span className="ml-auto text-[0.72rem] text-ink-2">
          {t('Showing')} {rows.length ? (cur - 1) * per + 1 : 0}–{Math.min(cur * per, rows.length)} {t('of')} {rows.length} {t('services')}
        </span>
        <select aria-label={t('Rows per page')} value={per} onChange={(e) => (setPer(Number(e.target.value)), setPage(1))} className={`${select} w-[6.3rem]`}>
          {[15, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {t('{n} per page', { n })}
            </option>
          ))}
        </select>
      </div>
    </Panel>
  );
}
