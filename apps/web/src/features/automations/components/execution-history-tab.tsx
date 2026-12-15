// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationRun, AutomationRunStatus, AutomationSummary } from '@servix/types';
import { RefreshCw, Square } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { dateTime, duration } from '@/features/server/settings/settings-format';
import { t } from '@/lib/i18n';
import { useAutomationRuns } from '../api/queries';
import { RUN_STATUS_TONE, runStatusLabel } from '../automations-format';
import { RunConsoleDrawer } from './run-console-drawer';

export function ExecutionHistoryTab({
  automations,
  canReadLogs,
  canRun,
  onStopRun,
}: {
  automations: AutomationSummary[];
  canReadLogs: boolean;
  canRun: boolean;
  onStopRun: (runId: string) => void;
}) {
  const [automationId, setAutomationId] = useState('');
  const [status, setStatus] = useState<AutomationRunStatus | ''>('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const runsQ = useAutomationRuns({
    automationId: automationId || undefined,
    status: status || undefined,
    limit: 50,
  });
  const runs = runsQ.data?.runs ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.65rem]">
      <div className="flex flex-wrap items-center justify-between gap-[0.5rem] rounded-[0.55rem] border border-line bg-panel px-[0.8rem] py-[0.55rem]">
        <div className="flex flex-wrap items-center gap-[0.5rem]">
          <select
            aria-label={t('Filter by automation')}
            value={automationId}
            onChange={(e) => setAutomationId(e.target.value)}
            className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] text-[0.74rem] text-white"
          >
            <option value="">{t('All automations')}</option>
            {automations.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t('Filter by status')}
            value={status}
            onChange={(e) => setStatus(e.target.value as AutomationRunStatus | '')}
            className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] text-[0.74rem] text-white"
          >
            <option value="">{t('All statuses')}</option>
            {(['running', 'queued', 'success', 'failed', 'timed_out', 'cancelled', 'interrupted', 'skipped'] as AutomationRunStatus[]).map(
              (s) => (
                <option key={s} value={s}>
                  {runStatusLabel(s)}
                </option>
              ),
            )}
          </select>
        </div>

        <Btn
          variant="outline"
          size="xs"
          icon={<RefreshCw className={`h-[0.78rem] w-[0.78rem] ${runsQ.isFetching ? 'animate-spin' : ''}`} />}
          onClick={() => void runsQ.refetch()}
        >
          {t('Refresh')}
        </Btn>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-[0.55rem] border border-line bg-panel">
        <table className="w-full border-collapse text-left text-[0.74rem]">
          <thead className="sticky top-0 border-b border-line bg-panel-2 text-[0.68rem] uppercase text-muted">
            <tr>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Automation')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Status')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Trigger')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Started')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Duration')}</th>
              <th className="px-[0.75rem] py-[0.5rem]">{t('Exit')}</th>
              <th className="px-[0.75rem] py-[0.5rem] text-right">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {runs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-[0.75rem] py-[2rem] text-center text-muted">
                  {runsQ.isLoading ? t('Loading execution history...') : t('No executions found.')}
                </td>
              </tr>
            ) : (
              runs.map((r: AutomationRun) => {
                const selected = (selectedRunId ?? runs[0]?.id) === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRunId(r.id)}
                    className={`cursor-pointer transition-colors ${
                      selected ? 'bg-[#121936]' : 'hover:bg-panel-2/60'
                    }`}
                  >
                    <td className="px-[0.75rem] py-[0.5rem] font-medium text-white">
                      {r.automationName ?? r.automationId}
                      {r.versionNumber && <span className="ml-[0.35rem] font-mono text-[0.66rem] text-subtle">v{r.versionNumber}</span>}
                    </td>
                    <td className="px-[0.75rem] py-[0.5rem]">
                      <Badge tone={RUN_STATUS_TONE[r.status]}>{runStatusLabel(r.status)}</Badge>
                    </td>
                    <td className="px-[0.75rem] py-[0.5rem] text-ink-2">
                      {r.trigger}
                      {r.triggeredByName ? ` · ${r.triggeredByName}` : ''}
                    </td>
                    <td className="px-[0.75rem] py-[0.5rem] text-muted">{dateTime(r.startedAt)}</td>
                    <td className="px-[0.75rem] py-[0.5rem] font-mono text-ink-2">
                      {r.durationSec != null ? duration(r.durationSec) : '…'}
                    </td>
                    <td className="px-[0.75rem] py-[0.5rem] font-mono text-ink-2">{r.exitCode ?? '—'}</td>
                    <td className="px-[0.75rem] py-[0.5rem] text-right">
                      {canRun && (r.status === 'running' || r.status === 'queued') && (
                        <Btn
                          variant="danger"
                          size="xs"
                          icon={<Square className="h-[0.7rem] w-[0.7rem]" />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onStopRun(r.id);
                          }}
                        >
                          {t('Stop')}
                        </Btn>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <RunConsoleDrawer
        runs={runs}
        selectedRunId={selectedRunId}
        canReadLogs={canReadLogs}
        canRun={canRun}
        refreshing={runsQ.isFetching}
        onSelectRun={setSelectedRunId}
        onRefresh={() => void runsQ.refetch()}
        onStopRun={onStopRun}
      />
    </div>
  );
}
