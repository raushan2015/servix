// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button, ProgressBar } from '@servix/ui';
import type { UpdateStatus } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { t } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import { useStartUpdateInstall } from '../api/actions/use-start-update-install';
import { useUpdateInstall } from '../api/queries';

/**
 * Update now: the button, then the bar that follows the installer step by step, then the way into the new
 * version. The panel restarts itself near the end; the bar waits through that.
 */
export function UpdateInstall({ update }: { update: UpdateStatus }) {
  const qc = useQueryClient();
  const start = useStartUpdateInstall();
  const { data: install, isError: away } = useUpdateInstall(true);
  const state = install?.state ?? 'idle';
  const [watched, setWatched] = useState(false);
  if (!watched && (state === 'running' || start.isSuccess)) setWatched(true);
  // The new version is running: the top bar and this dialog learn it.
  useEffect(() => {
    if (state === 'done') void qc.invalidateQueries({ queryKey: qk.update });
  }, [state, qc]);

  const active = watched || start.isSuccess;
  if (state === 'running' || (state === 'done' && active)) {
    const done = state === 'done';
    const percent = done ? 100 : away ? Math.max(install?.percent ?? 0, 90) : (install?.percent ?? 0);
    return (
      <div aria-live="polite">
        <div className="flex items-baseline justify-between gap-[0.8rem] text-[0.84rem]">
          <span className="min-w-0 truncate text-ink">{done ? t('The update is installed') : away ? t('The panel is restarting…') : install?.step}</span>
          <span className="shrink-0 font-mono text-[0.78rem] text-ink-2">{percent}%</span>
        </div>
        <ProgressBar value={percent} color={done ? 'var(--color-green)' : 'var(--color-brand)'} label={t('Update progress')} className="mt-[0.5rem] h-[0.5rem]" />
        {done ? (
          <div className="mt-[1rem] flex justify-end">
            <Button type="button" variant="solid" onClick={() => window.location.reload()} className="h-[2.3rem] px-[1.3rem]">
              {t('Open the new version')}
            </Button>
          </div>
        ) : (
          <p className="mt-[0.7rem] text-[0.78rem] text-ink-2">{t('Keep this page open. The panel restarts near the end and is away for a moment; nothing else running on the server is stopped.')}</p>
        )}
      </div>
    );
  }

  const failed = state === 'failed' && active;
  const error = start.error instanceof ApiError ? start.error.message : start.error ? t('The update could not be started') : '';
  return (
    <>
      {failed && (
        <div role="alert" className="mb-[0.9rem]">
          <p className="text-[0.84rem] text-red">{t('The update did not finish: {why}', { why: install?.step ?? '' })}</p>
          <pre className="mt-[0.5rem] max-h-[9rem] overflow-auto rounded-[0.4rem] border border-line-strong bg-panel-2 px-[0.8rem] py-[0.55rem] font-mono text-[0.72rem] whitespace-pre-wrap text-ink-2 scrollbar-thin">{install?.log}</pre>
        </div>
      )}
      <div className="flex items-center justify-between gap-[0.8rem]">
        <p className="text-[0.84rem] text-ink-2">{t('Install version {version} now. It takes a few minutes; the panel restarts once.', { version: update.latest ?? '' })}</p>
        <Button type="button" variant="solid" disabled={start.isPending} onClick={() => start.mutate()} className="h-[2.3rem] shrink-0 px-[1.3rem]">
          {start.isPending ? t('Starting…') : failed ? t('Try again') : t('Update now')}
        </Button>
      </div>
      {error && <p role="alert" className="mt-[0.6rem] text-[0.8rem] text-red">{error}</p>}
    </>
  );
}
