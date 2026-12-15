// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SystemUpdates } from '@servix/types';
import { ArrowUp, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { dateTime } from '../../settings-format';
import { useCheckUpdates } from '../api/actions/use-check-updates';
import { useStartUpgrade } from '../api/actions/use-start-upgrade';
import { useHostTask } from '../api/queries';
import { t as tr } from '@/lib/i18n';

/** Check for updates (refresh the package index), then upgrade everything with a live log. */
export function UpdateSystemDialog({ updates, onClose }: { updates?: SystemUpdates; onClose: () => void }) {
  const check = useCheckUpdates();
  const start = useStartUpgrade();
  const [taskId, setTaskId] = useState<string | null>(null);
  const task = useHostTask(taskId);
  const [error, setError] = useState<string>();
  const logRef = useRef<HTMLPreElement>(null);
  const u = check.data ?? updates;
  const t = task.data;
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [t?.log]);
  const run = async (p: Promise<unknown>) => {
    setError(undefined);
    try {
      await p;
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    }
  };
  return (
    <Dialog
      title={tr('Update System')}
      subtitle={u?.packageManager ? tr('Package manager: {packageManager}{v2}', { packageManager: u.packageManager, v2: u.checkedAt ? ` · index refreshed ${dateTime(u.checkedAt)}` : '' }) : tr('No supported package manager was found')}
      width="46rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[22rem] truncate text-[0.78rem] text-red">{error}</p>}
          <Btn size="md" disabled={!u?.packageManager || check.isPending || t?.state === 'running'} onClick={() => void run(check.mutateAsync())} icon={<RefreshCw className={`h-[0.9rem] w-[0.9rem] ${check.isPending ? 'animate-spin' : ''}`} />}>
            {check.isPending ? tr('Checking…') : tr('Check for Updates')}
          </Btn>
          <Btn variant="primary" size="md" disabled={!u?.packageManager || start.isPending || t?.state === 'running'} onClick={() => void run(start.mutateAsync().then((r) => setTaskId(r.id)))} icon={<ArrowUp className="h-[0.9rem] w-[0.9rem]" />}>
            {t?.state === 'running' ? tr('Upgrading…') : tr('Upgrade All')}
          </Btn>
        </>
      }
    >
      <p className="text-[0.86rem]">
        {u?.available == null ? (
          <span className="text-ink-2">{tr('Pending updates could not be counted.')}</span>
        ) : u.available === 0 ? (
          <StatusDot tone="green">{tr('Your system is up to date')}</StatusDot>
        ) : (
          <StatusDot tone="amber">
            {u.available} {tr('package')}{u.available === 1 ? '' : 's'} {tr('can be upgraded')}{u.security ? tr(' ({security} security)', { security: u.security }) : ''}
          </StatusDot>
        )}
      </p>
      {u?.warning && <pre className="mt-[0.5rem] max-h-[6rem] overflow-auto rounded-[0.35rem] border border-amber/40 bg-amber/10 p-[0.5rem] text-[0.7rem] whitespace-pre-wrap text-amber">Some repositories could not be refreshed:\n{u.warning}</pre>}
      <p className="mt-[0.4rem] text-[0.76rem] text-ink-2">{tr('Upgrading keeps your configuration files. A new kernel is used after the next reboot.')}</p>
      {t && (
        <>
          <p className="mt-[0.8rem] text-[0.8rem]">
            <StatusDot tone={t.state === 'running' ? 'amber' : t.state === 'done' ? 'green' : 'red'}>{t.state === 'running' ? tr('Upgrading…') : t.state === 'done' ? tr('Upgrade finished') : tr('Upgrade failed{v1}', { v1: t.exitCode != null ? ` (exit ${t.exitCode})` : '' })}</StatusDot>
          </p>
          <pre ref={logRef} className="scrollbar-thin mt-[0.4rem] h-[18rem] overflow-auto rounded-[0.4rem] border border-line-strong bg-[#030c19] p-[0.7rem] font-mono text-[0.72rem] leading-[1.05rem] whitespace-pre-wrap text-ink">
            {t.log || 'Starting…'}
          </pre>
        </>
      )}
    </Dialog>
  );
}
