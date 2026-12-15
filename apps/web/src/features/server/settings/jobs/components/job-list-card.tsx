// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { JobCategory, ScheduledJob } from '@servix/types';
import { CalendarDays, Download, Plus, Search, Upload } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Pager } from '@/features/server/settings/components/pager';
import { Panel } from '@/features/server/settings/components/panel';
import { CATEGORY } from '../jobs-format';
import { JOB_COLS, JobRow, type JobAction } from './job-row';
import { t, tk } from '@/lib/i18n';

export type JobSort = 'name' | 'description' | 'schedule' | 'lastRun' | 'nextRun' | 'status';
export interface JobFilter {
  q: string;
  status: '' | 'enabled' | 'disabled';
  category: '' | JobCategory;
}

const select = 'h-[2rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white';
const HEAD: [JobSort, string][] = [
  ['name', tk('Job Name')],
  ['description', tk('Description')],
  ['schedule', tk('Schedule')],
  ['lastRun', tk('Last Run')],
  ['nextRun', tk('Next Run')],
  ['status', tk('Status')],
];

/** Header buttons, search and filters, the job table and its pages. */
export function JobListCard(props: {
  rows: ScheduledJob[];
  /** When the list was read: "in 2 hours" is counted from it. */
  now: number;
  offset: number;
  total: number;
  page: number;
  pages: number;
  perPage: number;
  filter: JobFilter;
  sort: JobSort;
  selected: string | null;
  checked: Set<string>;
  loading: boolean;
  canManage: boolean;
  canRun?: boolean;
  onFilter: (f: JobFilter) => void;
  onSort: (s: JobSort) => void;
  onPage: (p: number) => void;
  onPerPage: (n: number) => void;
  onSelect: (id: string) => void;
  onCheck: (ids: string[], v: boolean) => void;
  onAction: (j: ScheduledJob, a: JobAction) => void;
  onBulk: (a: 'enable' | 'disable' | 'delete') => void;
  onImport: () => void;
  onExport: () => void;
  onAdd: () => void;
}) {
  const { rows, filter: f, checked } = props;
  const all = rows.length > 0 && rows.every((r) => checked.has(r.id));
  return (
    <Panel
      icon={CalendarDays}
      title={t('Job List')}
      subtitle={t('Manage all scheduled jobs on your server.')}
      className="min-h-0"
      actions={
        <>
          <Btn size="md" className="w-[7.1rem]" disabled={!props.canManage} onClick={props.onImport} icon={<Upload className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Import')}
          </Btn>
          <Btn size="md" className="w-[7.1rem]" onClick={props.onExport} icon={<Download className="h-[0.95rem] w-[0.95rem]" />}>
            {t('Export')}
          </Btn>
          <Btn variant="primary" size="md" className="w-[7.4rem]" disabled={!props.canManage} onClick={props.onAdd} icon={<Plus className="h-[1rem] w-[1rem]" />}>
            {t('Add Job')}
          </Btn>
        </>
      }
    >
      <div className="mx-[0.7rem] mt-[0.5rem] flex shrink-0 items-center gap-[0.55rem]">
        <label className="flex h-[2rem] w-[27rem] max-lg:max-w-full items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem]">
          <Search className="h-[1rem] w-[1rem] text-ink-2" />
          <input value={f.q} onChange={(e) => props.onFilter({ ...f, q: e.target.value })} placeholder={t('Search jobs (name, command, description...)')} aria-label={t('Search jobs')} className="min-w-0 flex-1 bg-transparent text-[0.78rem] text-ink outline-none placeholder:text-ink-2" />
        </label>
        <select aria-label={t('Status')} value={f.status} onChange={(e) => props.onFilter({ ...f, status: e.target.value as JobFilter['status'] })} className={`${select} w-[8.8rem]`}>
          <option value="">{t('All Status')}</option>
          <option value="enabled">{t('Enabled')}</option>
          <option value="disabled">{t('Disabled')}</option>
        </select>
        <select aria-label={t('Category')} value={f.category} onChange={(e) => props.onFilter({ ...f, category: e.target.value as JobFilter['category'] })} className={`${select} w-[10.3rem]`}>
          <option value="">{t('All Categories')}</option>
          {Object.entries(CATEGORY).map(([id, c]) => (
            <option key={id} value={id}>
              {c.label}
            </option>
          ))}
        </select>
        {checked.size > 0 && (
          <span className="ml-auto flex items-center gap-[0.45rem] text-[0.76rem] text-ink">
            {checked.size} {t('selected')}
            <Btn size="xs" disabled={!props.canManage} onClick={() => props.onBulk('enable')}>
              {t('Enable')}
            </Btn>
            <Btn size="xs" disabled={!props.canManage} onClick={() => props.onBulk('disable')}>
              {t('Disable')}
            </Btn>
            <Btn size="xs" variant="danger" disabled={!props.canManage} onClick={() => props.onBulk('delete')}>
              {t('Delete')}
            </Btn>
          </span>
        )}
      </div>
      <div className="mx-[0.7rem] mt-[0.45rem] flex min-h-0 flex-1 flex-col">
        <div role="row" className={`${JOB_COLS} h-[1.8rem] shrink-0 text-[0.76rem] text-ink-2`}>
          <span className="flex justify-center">
            <input type="checkbox" aria-label={t('Select all on this page')} checked={all} onChange={(e) => props.onCheck(rows.map((r) => r.id), e.target.checked)} className="h-[0.8rem] w-[0.8rem] accent-brand-deep" />
          </span>
          <span className="text-center">#</span>
          {HEAD.map(([k, label]) => (
            <button key={k} type="button" onClick={() => props.onSort(k)} className={`flex items-center gap-[0.3rem] text-left hover:text-white ${props.sort === k ? 'text-white' : ''}`}>
              <span className="text-[0.5rem]">▴</span>
              {t(label)}
            </button>
          ))}
          <span className="pr-[3.8rem] text-right">{t('Actions')}</span>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {props.loading && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('Reading crontabs…')}</p>}
          {!props.loading && !rows.length && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('No scheduled jobs match. Add Job creates one.')}</p>}
          {rows.map((j, i) => (
            <JobRow key={j.id} n={props.offset + i + 1} j={j} now={props.now} selected={props.selected === j.id} checked={checked.has(j.id)} canManage={props.canManage} canRun={props.canRun} onSelect={() => props.onSelect(j.id)} onCheck={(v) => props.onCheck([j.id], v)} onAction={(a) => props.onAction(j, a)} />
          ))}
        </div>
        <footer className="flex h-[2.5rem] shrink-0 items-center gap-[0.8rem]">
          <Pager page={props.page} pages={props.pages} onPage={props.onPage} />
          <span className="ml-auto text-[0.76rem] text-ink">
            {t('Showing')} {props.total ? props.offset + 1 : 0}-{props.offset + rows.length} {t('of')} {props.total} {t('jobs')}
          </span>
          <select aria-label={t('Per page')} value={props.perPage} onChange={(e) => props.onPerPage(Number(e.target.value))} className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.76rem] text-white">
            {[10, 20, 50].map((n) => (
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
