// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { JobRun } from '@servix/types';
import { TextViewerDialog } from '@/features/server/settings/components/text-viewer-dialog';
import { dateTime } from '@/features/server/settings/settings-format';
import { useJobOutput } from '../../api/queries';
import { t } from '@/lib/i18n';

/** What one run printed (stdout and stderr). */
export function JobOutputDialog({ name, run, onClose }: { name: string; run: JobRun; onClose: () => void }) {
  const out = useJobOutput(run.jobId, run.id);
  const status = run.status === 'running' ? 'still running' : `exit code ${run.exitCode}`;
  return <TextViewerDialog title={t('{name} — output', { name })} subtitle={`${dateTime(run.startedAt)} · ${run.trigger === 'manual' ? 'run manually' : 'scheduled run'} · ${status}${out.data?.truncated ? ' · last 256 KB' : ''}`} text={out.data?.text} loading={out.isLoading} error={out.error?.message} fileName={`${name.replace(/[^\w.-]+/g, '_')}-${run.id}.log`} onClose={onClose} />;
}
