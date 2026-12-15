// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess, ProcessSignal, ProcessSignalResult } from '@servix/types';
import { Cpu } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useServerHistory, useServerOverview } from '@/features/server/api/queries';
import { ServerTerminal } from '@/features/server/components/server-terminal';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '@/features/server/settings/components/feedback-bar';
import { SettingsHeader } from '@/features/server/settings/components/settings-header';
import { SettingsShell } from '@/features/server/settings/components/settings-shell';
import { downloadText } from '@/features/server/settings/settings-format';
import { useFeedback } from '@/features/server/settings/use-feedback';
import { useSignalProcesses } from './api/actions/use-signal-processes';
import { useProcesses } from './api/queries';
import { CpuByProcessCard } from './components/cpu-by-process-card';
import { KillDialog } from './components/dialogs/kill-dialog';
import { ProcessTreeDialog } from './components/dialogs/process-tree-dialog';
import { ReniceDialog } from './components/dialogs/renice-dialog';
import { MemoryByProcessCard } from './components/memory-by-process-card';
import { ProcessDetailsCard } from './components/process-details-card';
import { ProcessFiltersBar } from './components/process-filters-bar';
import type { ProcessAction } from './components/process-row-menu';
import { ProcessStatesCard } from './components/process-states-card';
import { ProcessStats } from './components/process-stats';
import { ProcessTable } from './components/process-table';
import { QuickProcessActions, type QuickAction } from './components/quick-process-actions';
import { matches, sortProcesses, toCsv, topByName, type ProcessFilter, type SortKey } from './process-filters';
import { t } from '@/lib/i18n';

type Dialog = { kind: 'kill'; by: 'name' | 'pid' } | { kind: 'tree' } | { kind: 'renice'; p: HostProcess } | { kind: 'terminal' } | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> } | null;

const SIGNAL_LABEL: Partial<Record<ProcessSignal, string>> = { get TERM() { return t('Terminate'); }, get KILL() { return t('Kill'); }, get STOP() { return t('Pause'); }, get CONT() { return t('Continue'); }, get HUP() { return t('Reload'); } };

/** My Server › Settings › Processes. ?q= opens it on a search (links from Logs). */
export function ProcessesView() {
  const router = useRouter();
  const params = useSearchParams();
  const { activeId, can, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('system:config');
  const list = useProcesses(true);
  const overview = useServerOverview();
  const history = useServerHistory('1h');
  const signal = useSignalProcesses();
  const fb = useFeedback();
  const searchRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<ProcessFilter>(() => ({ q: params.get('q') ?? '', user: '', state: '', kind: '', mine: true }));
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'pid', dir: 1 });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);

  const all = useMemo(() => list.data?.processes ?? [], [list.data]);
  const filtered = useMemo(() => sortProcesses(all.filter((p) => matches(p, f)), sort.key, sort.dir), [all, f, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * perPage, current * perPage);
  const users = useMemo(() => [...new Set(all.map((p) => p.user))].sort(), [all]);
  const pid = selected ?? rows[0]?.pid ?? null;

  const report = (r: ProcessSignalResult, verb: string) => {
    if (r.failed.length) fb.setError(t('{verb}: {length} sent; failed {v3}', { verb, length: r.sent.length, v3: r.failed.map((x) => `${x.pid} (${x.reason})`).join(', ') }));
    else fb.setNotice(t('{verb}: signal sent to {v2}.', { verb, v2: r.sent.join(', ') }));
  };
  const sendSignal = (pids: number[], s: ProcessSignal, what: string) => {
    const verb = SIGNAL_LABEL[s] ?? `SIG${s}`;
    const run = () => signal.mutateAsync({ pids, signal: s }).then((r) => report(r, verb));
    if (s === 'TERM' || s === 'KILL' || s === 'STOP')
      return setDialog({ kind: 'confirm', title: `${verb} ${what}?`, body: s === 'KILL' ? t('SIGKILL stops it immediately; unsaved work in the process is lost.') : s === 'STOP' ? t('The process freezes until it receives SIGCONT.') : t('SIGTERM asks the process to exit cleanly.'), confirm: verb, run });
    void fb.run(run());
  };
  const onRow = (p: HostProcess, a: ProcessAction) => {
    if (a === 'details') return setSelected(p.pid);
    if (a === 'logs') return router.push(`/server/settings/logs?q=${encodeURIComponent(p.name)}`);
    if (a === 'renice') return setDialog({ kind: 'renice', p });
    sendSignal([p.pid], a, `${p.name} (${p.pid})`);
  };
  const onQuick = (a: QuickAction) => {
    if (a === 'find') return searchRef.current?.focus();
    if (a === 'kill-name') return setDialog({ kind: 'kill', by: 'name' });
    if (a === 'kill-pid') return setDialog({ kind: 'kill', by: 'pid' });
    if (a === 'tree') return setDialog({ kind: 'tree' });
    downloadText(`processes-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}.csv`, toCsv(filtered), 'text/csv');
  };

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Cpu}
          crumb={t('Processes')}
          title={t('Processes')}
          subtitle={t('Monitor and manage running processes on your {v1} server. View system resource usage, search processes, and manage them safely.', { v1: overview.data?.system.osName.split(' ')[0] ?? 'Linux' })}
          updatedAt={list.dataUpdatedAt || undefined}
          refreshing={list.isFetching}
          onRefresh={() => void invalidate([['server', 'processes']])}
        />
      }
    >
      <div key={activeId}>
      <ProcessStats o={overview.data} h={history.data} counts={list.data?.counts} />
      <div className="mt-[0.6rem]">
        <ProcessFiltersBar
          f={f}
          users={users}
          selected={checked.size}
          canManage={canManage}
          refreshing={list.isFetching}
          searchRef={searchRef}
          onChange={(next) => {
            setF(next);
            setPage(1);
          }}
          onRefresh={() => void invalidate([['server', 'processes']])}
          onTerminate={() => sendSignal([...checked], 'TERM', `${checked.size} process${checked.size === 1 ? '' : 'es'}`)}
        />
      </div>
      {(fb.error || fb.notice || list.error) && (
        <div className="mt-[0.4rem]">
          <FeedbackBar error={fb.error ?? list.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      <div className="mt-[0.55rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_26.6rem] lg:grid-rows-[minmax(0,1fr)_11.1rem] gap-[0.6rem]">
        <ProcessTable
          rows={rows}
          total={filtered.length}
          page={current}
          pages={pages}
          perPage={perPage}
          sort={sort.key}
          dir={sort.dir}
          selected={pid}
          checked={checked}
          loading={list.isLoading}
          canManage={canManage}
          onSort={(key) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'cpuPct' || key === 'memPct' || key === 'rss' || key === 'vsz' ? -1 : 1 }))}
          onPage={setPage}
          onPerPage={(n) => {
            setPerPage(n);
            setPage(1);
          }}
          onSelect={setSelected}
          onCheck={(pids, on) =>
            setChecked((c) => {
              const n = new Set(c);
              for (const x of pids) {
                if (on) n.add(x);
                else n.delete(x);
              }
              return n;
            })
          }
          onAction={onRow}
        />
        <ProcessDetailsCard
          pid={pid}
          all={all}
          cores={list.data?.cores ?? 0}
          memTotal={list.data?.memTotal ?? 0}
          canManage={canManage}
          onSelect={setSelected}
          onTerminal={() => setDialog({ kind: 'terminal' })}
          onLogs={(p) => router.push(p.unit ? `/server/settings/logs?source=${encodeURIComponent(`unit:${p.unit}`)}` : `/server/settings/logs?q=${encodeURIComponent(p.name)}`)}
          onSignal={(p, s) => sendSignal([p.pid], s, `${p.name} (${p.pid})`)}
        />
        <div className="lg:col-span-2 grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[15.5rem_15.7rem_17.7rem_minmax(0,1fr)] gap-[0.6rem]">
          <CpuByProcessCard rows={topByName(all, 'cpuPct')} />
          <MemoryByProcessCard rows={topByName(all, 'rss')} />
          <ProcessStatesCard counts={list.data?.counts} />
          <QuickProcessActions canManage={canManage} onAction={onQuick} />
        </div>
      </div>

      {dialog?.kind === 'kill' && <KillDialog by={dialog.by} onDone={(r) => report(r, t('Signal'))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'tree' && <ProcessTreeDialog processes={all} onSelect={setSelected} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'renice' && <ReniceDialog p={dialog.p} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'terminal' && <ServerTerminal onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && (
        <ConfirmDialog
          title={dialog.title}
          body={dialog.body}
          confirm={dialog.confirm}
          onConfirm={async () => {
            await dialog.run();
            setChecked(new Set());
          }}
          onClose={() => setDialog(null)}
        />
      )}
      </div>
    </SettingsShell>
  );
}
