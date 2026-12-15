// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Dialog } from '@/components/form/dialog';
import { invalidateServerQueries, useServerApi } from '@/lib/use-server-api';
import { useHostTask } from '../packages/api/queries';
import { Btn } from './btn';
import { StatusDot } from './status-dot';
import { t as tr } from '@/lib/i18n';

export interface HostTaskProgress {
  percent: number;
  running: boolean;
  completed: number;
  total: number;
  currentItem: string | null;
}

/** Derives compact progress bar state from a HostTask and optional item count. */
export function deriveHostTaskProgress(task: HostTask | undefined, totalItems = 1): HostTaskProgress {
  const total = Math.max(1, totalItems);
  if (!task) return { percent: 10, running: true, completed: 0, total, currentItem: null };
  if (task.state === 'done') return { percent: 100, running: false, completed: total, total, currentItem: null };

  const log = task.log ?? '';
  if (total > 1) {
    let completed = 0;
    let currentItem: string | null = null;
    for (const rawLine of log.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('== ')) continue;
      if (line.endsWith(': installed') || line.endsWith(': FAILED')) completed += 1;
      else currentItem = line.slice(3).trim() || null;
    }
    const clamped = Math.min(total, completed);
    if (task.state === 'failed') {
      return { percent: Math.max(12, Math.round((clamped / total) * 100)), running: false, completed: clamped, total, currentItem };
    }
    const partial = currentItem ? 0.35 : 0.1;
    const percent = Math.min(95, Math.max(8, Math.round(((clamped + partial) / total) * 100)));
    return { percent, running: true, completed: clamped, total, currentItem };
  }

  if (task.state === 'failed') return { percent: 100, running: false, completed: 0, total: 1, currentItem: null };
  const lower = log.toLowerCase();
  if (/setting up|unpacking|installing\s*:|verifying|running scriptlet|configuring|triggers for/.test(lower)) {
    return { percent: 78, running: true, completed: 0, total: 1, currentItem: null };
  }
  if (/get:|fetching|downloading|retrieving|need to get|total download/.test(lower)) {
    return { percent: 48, running: true, completed: 0, total: 1, currentItem: null };
  }
  if (log.trim().length > 0) return { percent: 24, running: true, completed: 0, total: 1, currentItem: null };
  return { percent: 12, running: true, completed: 0, total: 1, currentItem: null };
}

/** Live log of a background host task (package install…); `onDone` runs once when it finishes. */
export function HostTaskDialog({ title, taskId, totalItems = 1, onDone, onClose }: { title: string; taskId: string; totalItems?: number; onDone?: (t: HostTask) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const { activeId } = useServerApi();
  const boundServerRef = useRef(activeId);
  const task = useHostTask(taskId);
  const t = task.data;
  const logRef = useRef<HTMLPreElement>(null);
  const reported = useRef(false);
  const progress = deriveHostTaskProgress(t, totalItems);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    if (t && t.state !== 'running' && !reported.current) {
      reported.current = true;
      void invalidateServerQueries(qc, boundServerRef.current, [['server'], ['activity']]);
      onDone?.(t);
    }
  }, [t, onDone, qc]);

  const barTone = t?.state === 'done' ? 'bg-green' : t?.state === 'failed' ? 'bg-red' : 'bg-blue animate-pulse';

  return (
    <Dialog
      title={title}
      subtitle={t ? (t.state === 'running' ? tr('Running…') : t.state === 'done' ? tr('Finished') : tr('Failed (exit {v1})', { v1: t.exitCode ?? '?' })) : tr('Starting…')}
      width="46rem"
      onClose={onClose}
      footer={
        <Btn size="md" onClick={onClose}>
          {t?.state === 'running' ? tr('Hide (keeps running)') : tr('Close')}
        </Btn>
      }
    >
      <div className="flex items-center justify-between gap-[0.6rem]">
        {t ? (
          <StatusDot tone={t.state === 'running' ? 'blue' : t.state === 'done' ? 'green' : 'red'}>
            {t.state === 'running'
              ? progress.total > 1
                ? progress.currentItem
                  ? tr('Installing {v1} of {v2}: {v3}', { v1: Math.min(progress.completed + 1, progress.total), v2: progress.total, v3: progress.currentItem })
                  : tr('Installing {v1} of {v2}…', { v1: progress.completed, v2: progress.total })
                : tr('Working')
              : t.state === 'done'
                ? tr('Done')
                : tr('Failed')}
          </StatusDot>
        ) : (
          <StatusDot tone="blue">{tr('Starting…')}</StatusDot>
        )}
        <span className="font-mono text-[0.7rem] text-ink-2">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-[0.45rem] h-[0.35rem] w-full overflow-hidden rounded-full bg-white/10"
      >
        <div className={`h-full rounded-full transition-all duration-500 ${barTone}`} style={{ width: `${progress.percent}%` }} />
      </div>
      <pre ref={logRef} className="mt-[0.6rem] h-[20rem] overflow-auto rounded-[0.4rem] border border-line bg-[#040d1d] p-[0.7rem] font-mono text-[0.7rem] leading-[1.05rem] whitespace-pre-wrap text-ink">
        {t?.log || tr('Waiting for output…')}
      </pre>
    </Dialog>
  );
}
