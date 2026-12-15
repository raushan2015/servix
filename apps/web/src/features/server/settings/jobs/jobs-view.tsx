// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { JobInput } from '@servix/validation';
import type { JobRun, ScheduledJob } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, SquareTerminal } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useActiveServer } from '@/features/connect/active-server-context';
import { invalidateJobs } from './api/invalidate';
import { FeedbackBar } from '@/features/server/settings/components/feedback-bar';
import { SettingsHeader } from '@/features/server/settings/components/settings-header';
import { SettingsShell } from '@/features/server/settings/components/settings-shell';
import { downloadText } from '@/features/server/settings/settings-format';
import { useFeedback } from '@/features/server/settings/use-feedback';
import { useDeleteJob } from './api/actions/use-delete-job';
import { useRunJob } from './api/actions/use-run-job';
import { useSaveJob } from './api/actions/use-save-job';
import { useSetJobEnabled } from './api/actions/use-set-job-enabled';
import { useJobRuns, useJobsOverview } from './api/queries';
import { ImportJobsDialog } from './components/dialogs/import-jobs-dialog';
import { JobDialog } from './components/dialogs/job-dialog';
import { JobOutputDialog } from './components/dialogs/job-output-dialog';
import { JobRunsDialog } from './components/dialogs/job-runs-dialog';
import { ExecutionHistoryCard } from './components/execution-history-card';
import { JobDetailsCard, type JobDraft } from './components/job-details-card';
import { JobListCard, type JobFilter, type JobSort } from './components/job-list-card';
import type { JobAction } from './components/job-row';
import { JobStats } from './components/job-stats';
import { ScheduleConfigCard } from './components/schedule-config-card';
import { exportJobs } from './jobs-format';
import { t } from '@/lib/i18n';

type Dialog =
  | { kind: 'job'; title: string; initial?: Partial<JobInput> }
  | { kind: 'import' }
  | { kind: 'runs'; job: ScheduledJob }
  | { kind: 'output'; name: string; run: JobRun }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

const draftOf = (j: ScheduledJob | null): JobDraft => ({ name: j?.name ?? '', description: j?.description ?? '', command: j?.command ?? '', schedule: j?.schedule ?? '' });

const SORTERS: Record<JobSort, (a: ScheduledJob, b: ScheduledJob) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  description: (a, b) => a.description.localeCompare(b.description),
  schedule: (a, b) => a.schedule.localeCompare(b.schedule),
  lastRun: (a, b) => (b.lastRun ? Date.parse(b.lastRun.startedAt) : 0) - (a.lastRun ? Date.parse(a.lastRun.startedAt) : 0),
  nextRun: (a, b) => (a.nextRun ? Date.parse(a.nextRun) : Infinity) - (b.nextRun ? Date.parse(b.nextRun) : Infinity),
  status: (a, b) => Number(b.enabled) - Number(a.enabled),
};

/** My Server › Settings › Scheduled Jobs. */
export function JobsView() {
  const qc = useQueryClient();
  const { activeId, hasScope, isRemote, activeServer } = useActiveServer();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && (!isRemote || (activeServer.supportsRemoteAdmin && hasScope('automation:manage')));
  const canRun = localManage && (!isRemote || (activeServer.supportsRemoteAdmin && (hasScope('automation:run') || hasScope('automation:manage'))));
  const overview = useJobsOverview();
  const fb = useFeedback();
  const save = useSaveJob();
  const enable = useSetJobEnabled();
  const del = useDeleteJob();
  const runJob = useRunJob();
  const [filter, setFilter] = useState<JobFilter>({ q: '', status: '', category: '' });
  const [sort, setSort] = useState<JobSort | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);

  const jobs = useMemo(() => overview.data?.jobs ?? [], [overview.data]);
  const filtered = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    const list = jobs.filter((j) => (!q || `${j.name} ${j.description} ${j.command}`.toLowerCase().includes(q)) && (!filter.status || (filter.status === 'enabled') === j.enabled) && (!filter.category || j.category === filter.category));
    return sort ? [...list].sort(SORTERS[sort]) : list;
  }, [jobs, filter, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const offset = (current - 1) * perPage;
  const rows = filtered.slice(offset, offset + perPage);
  const job = jobs.find((j) => j.id === selectedId) ?? rows[0] ?? null;
  const runs = useJobRuns(job?.managed ? job.id : null, 5);

  // The selected job's editable copy; it resets when another job is selected or the job changes on the server.
  const [draft, setDraft] = useState<{ key: string; d: JobDraft }>({ key: '', d: draftOf(null) });
  const key = job ? `${job.id}|${job.name}|${job.description}|${job.command}|${job.schedule}` : '';
  const d = draft.key === key ? draft.d : draftOf(job);
  const setD = (p: Partial<JobDraft>) => setDraft({ key, d: { ...d, ...p } });
  const dirty = !!job && JSON.stringify(d) !== JSON.stringify(draftOf(job));

  const onAction = (j: ScheduledJob, a: JobAction) => {
    if (a === 'run') return void fb.run(runJob.mutateAsync({ id: j.id }), `${j.name} started — its output appears in Execution History.`);
    if (a === 'toggle') return void fb.run(enable.mutateAsync({ id: j.id, enabled: !j.enabled }), `${j.name} ${j.enabled ? 'disabled' : 'enabled'}.`);
    if (a === 'edit') return setDialog({ kind: 'job', title: t('Edit {name}', { name: j.name }), initial: { id: j.id, name: j.name, description: j.description, command: j.command, schedule: j.schedule, category: j.category === 'system' ? 'custom' : j.category, enabled: j.enabled } });
    if (a === 'duplicate') return setDialog({ kind: 'job', title: t('Duplicate Job'), initial: { name: `${j.name} (copy)`.slice(0, 80), description: j.description.startsWith('Runs as') ? t('Copied from {source}', { source: j.source }) : j.description, command: j.command, schedule: j.schedule, category: j.category === 'system' ? 'maintenance' : j.category, enabled: false } });
    setDialog({ kind: 'confirm', title: t('Delete {name}?', { name: j.name }), body: t('The job is removed from the crontab together with its run history. The command itself (scripts) is not touched.'), confirm: t('Delete Job'), run: () => del.mutateAsync({ id: j.id }).then(() => fb.setNotice(t('Deleted {name}.', { name: j.name }))) });
  };
  const onBulk = (a: 'enable' | 'disable' | 'delete') => {
    const targets = jobs.filter((j) => checked.has(j.id) && j.managed);
    const skipped = checked.size - targets.length;
    const note = skipped ? ` (${skipped} system job${skipped === 1 ? '' : 's'} skipped)` : '';
    const each = (fn: (j: ScheduledJob) => Promise<unknown>) => targets.reduce((p, j) => p.then(() => fn(j)), Promise.resolve<unknown>(undefined)).then(() => setChecked(new Set()));
    if (a === 'delete') return setDialog({ kind: 'confirm', title: t('Delete {length} job{v2}?', { length: targets.length, v2: targets.length === 1 ? '' : 's' }), body: t('They are removed from the crontab with their run history{note}.', { note }), confirm: t('Delete Jobs'), run: () => each((j) => del.mutateAsync({ id: j.id })) });
    void fb.run(
      each((j) => enable.mutateAsync({ id: j.id, enabled: a === 'enable' })),
      `${targets.length} job${targets.length === 1 ? '' : 's'} ${a}d${note}.`,
    );
  };

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={CalendarClock}
          crumb={t('Scheduled Jobs')}
          title={t('Scheduled Jobs')}
          subtitle={t('Create and manage scheduled tasks (cron jobs) to automate system maintenance, backups, updates, and custom scripts.')}
          updatedAt={overview.dataUpdatedAt || undefined}
          refreshing={overview.isFetching}
          onRefresh={() => void invalidateJobs(qc, activeId)}
        />
      }
    >
      <div className="mb-[0.55rem] flex flex-wrap items-center justify-between gap-[0.6rem] rounded-[0.45rem] border border-brand/35 bg-brand/10 px-[0.8rem] py-[0.45rem] text-[0.76rem] text-ink">
        <div className="flex items-center gap-[0.5rem]">
          <SquareTerminal className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
          <span>{t('Scheduled Jobs are now unified with Settings › Automation — with a code editor, version history, live logs, and safer execution policies backed by the same schedule store.')}</span>
        </div>
        <Link
          href="/settings/automation"
          className="inline-flex h-[1.7rem] items-center rounded-[0.35rem] border border-brand-deep bg-brand-deep px-[0.7rem] text-[0.72rem] font-medium text-white hover:bg-brand"
        >
          {t('Open Automation')}
        </Link>
      </div>
      <JobStats o={overview.data} now={overview.dataUpdatedAt} />
      {overview.data && !overview.data.cronRunning && (
        <p role="alert" className="mt-[0.45rem] rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.8rem] py-[0.3rem] text-[0.78rem] text-amber">
          {t('No cron daemon is running on this server, so jobs will not start on schedule. Start it (e.g.')} <code>systemctl enable --now cron</code>{t(') — Run Now still works.')}
        </p>
      )}
      {(fb.error || fb.notice || overview.error) && (
        <div className="mt-[0.45rem]">
          <FeedbackBar error={fb.error ?? overview.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      <div className="mt-[0.7rem] grid min-h-0 flex-1 lg:grid-rows-[minmax(0,1fr)_15.2rem] gap-[0.6rem]">
        <JobListCard
          rows={rows}
          now={overview.dataUpdatedAt}
          offset={offset}
          total={filtered.length}
          page={current}
          pages={pages}
          perPage={perPage}
          filter={filter}
          sort={sort ?? 'name'}
          selected={job?.id ?? null}
          checked={checked}
          loading={overview.isLoading}
          canManage={canManage}
          canRun={canRun}
          onFilter={(f) => {
            setFilter(f);
            setPage(1);
          }}
          onSort={setSort}
          onPage={setPage}
          onPerPage={(n) => {
            setPerPage(n);
            setPage(1);
          }}
          onSelect={setSelectedId}
          onCheck={(ids, v) =>
            setChecked((c) => {
              const n = new Set(c);
              for (const id of ids) {
                if (v) n.add(id);
                else n.delete(id);
              }
              return n;
            })
          }
          onAction={onAction}
          onBulk={onBulk}
          onImport={() => setDialog({ kind: 'import' })}
          onExport={() => downloadText(`scheduled-jobs-${new Date().toISOString().slice(0, 10)}.json`, exportJobs(jobs), 'application/json')}
          onAdd={() => setDialog({ kind: 'job', title: t('Add Job') })}
        />
        <div className="grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[21.1rem_23.6rem_minmax(0,1fr)] gap-[0.6rem]">
          <JobDetailsCard
            job={job}
            draft={d}
            dirty={dirty}
            saving={save.isPending}
            canManage={canManage}
            onDraft={setD}
            onDiscard={() => setDraft({ key, d: draftOf(job) })}
            onSave={() => job && void fb.run(save.mutateAsync({ id: job.id, ...d, category: job.category === 'system' ? 'custom' : job.category, enabled: job.enabled }), `${d.name} saved.`)}
            onToggle={(v) => job && void fb.run(enable.mutateAsync({ id: job.id, enabled: v }), `${job.name} ${v ? 'enabled' : 'disabled'}.`)}
            onEdit={() => job && onAction(job, 'edit')}
            onDelete={() => job && onAction(job, 'delete')}
          />
          <ScheduleConfigCard expr={d.schedule} disabled={!job?.managed || !canManage} onChange={(schedule) => setD({ schedule })} />
          <ExecutionHistoryCard runs={runs.data ?? []} managed={!!job?.managed} loading={runs.isLoading} onView={(r) => job && setDialog({ kind: 'output', name: job.name, run: r })} onAll={() => job && setDialog({ kind: 'runs', job })} />
        </div>
      </div>

      {dialog?.kind === 'job' && <JobDialog title={dialog.title} initial={dialog.initial} onSaved={(n) => fb.setNotice(t('{n} saved.', { n }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportJobsDialog onDone={(n) => fb.setNotice(t('Imported {n} job{v2}.', { n, v2: n === 1 ? '' : 's' }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'runs' && <JobRunsDialog id={dialog.job.id} name={dialog.job.name} onView={(r) => setDialog({ kind: 'output', name: dialog.job.name, run: r })} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'output' && <JobOutputDialog name={dialog.name} run={dialog.run} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
    </SettingsShell>
  );
}
