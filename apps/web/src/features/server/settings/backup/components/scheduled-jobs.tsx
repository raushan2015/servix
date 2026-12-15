// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BackupJob, HostTask } from '@servix/types';
import { CalendarClock, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { Panel } from '@/features/server/settings/components/panel';
import { useFeedback } from '../../use-feedback';
import { useDeleteBackupJob } from '../api/actions/use-delete-backup-job';
import { useRunBackupJob } from '../api/actions/use-run-backup-job';
import { useSaveBackupJob } from '../api/actions/use-save-backup-job';
import { useSetBackupJobActive } from '../api/actions/use-set-backup-job-active';
import { useBackupJobs } from '../api/queries';
import { BackupJobDialog } from './backup-job-dialog';
import { t as tr } from '@/lib/i18n';

const STATUS: Record<BackupJob['status'], string> = { Success: 'text-green-500', Failed: 'text-red-500', Running: 'text-amber-500', Pending: 'text-ink-2' };
const DOT: Record<BackupJob['status'], string> = { Success: 'bg-green-500', Failed: 'bg-red-500', Running: 'bg-amber-500', Pending: 'bg-ink-2' };
type Dialog = { kind: 'new' } | { kind: 'edit'; id: string } | { kind: 'delete'; job: BackupJob } | null;

/** Backup jobs Servix runs itself (create, edit, pause, run now), plus backup cron lines found on the host. */
export function ScheduledJobs({ jobs, canManage }: { jobs: BackupJob[]; canManage: boolean }) {
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const defs = useBackupJobs(dialog?.kind === 'edit');
  const save = useSaveBackupJob();
  const del = useDeleteBackupJob();
  const active = useSetBackupJobActive();
  const run = useRunBackupJob();
  const editing = dialog?.kind === 'edit' ? defs.data?.find((d) => d.id === dialog.id) : undefined;
  const icon = 'flex h-[1.45rem] w-[1.45rem] items-center justify-center rounded border border-line text-ink-2 transition-colors hover:text-white disabled:opacity-40';

  return (
    <Panel
      icon={CalendarClock}
      title={tr('Scheduled Backup Jobs')}
      actions={
        <Btn icon={<Plus className="h-[0.8rem] w-[0.8rem]" />} disabled={!canManage} onClick={() => setDialog({ kind: 'new' })}>
          {tr('New Job')}
        </Btn>
      }
      bodyClassName="px-[0.9rem] pb-[0.9rem]"
      className="h-full min-h-0 flex-1"
    >
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[0.75rem]">
          <thead>
            <tr className="border-b border-white/5 text-ink-2">
              <th className="py-[0.5rem] font-medium">{tr('Name')}</th>
              <th className="w-[6.5rem] py-[0.5rem] font-medium">{tr('Schedule')}</th>
              <th className="w-[4.5rem] py-[0.5rem] font-medium">{tr('Status')}</th>
              <th className="w-[8.5rem] py-[0.5rem] text-right font-medium">{tr('Active')}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="py-[0.5rem] pr-[0.5rem] text-white">
                  <p className="truncate">{j.name}</p>
                  <p className="truncate text-[0.66rem] text-ink-2">{j.managed ? tr('Last run: {lastRun}', { lastRun: j.lastRun }) : tr('Found in cron — edit it under Scheduled Jobs')}</p>
                </td>
                <td className="py-[0.5rem] text-ink-2">{j.schedule}</td>
                <td className="py-[0.5rem]">
                  <div className="flex items-center gap-[0.3rem]">
                    <span className={`h-[0.4rem] w-[0.4rem] rounded-full ${DOT[j.status]}`} />
                    <span className={STATUS[j.status]}>{j.managed ? j.status : 'cron'}</span>
                  </div>
                </td>
                <td className="py-[0.5rem]">
                  {j.managed && (
                    <div className="flex items-center justify-end gap-[0.3rem]">
                      <Toggle checked={j.active} disabled={!canManage || active.isPending} label={tr('{name} schedule', { name: j.name })} onChange={(on) => void fb.run(active.mutateAsync({ id: j.id, active: on }), `${j.name}: schedule ${on ? 'resumed' : 'paused'}.`)} />
                      <button type="button" title={tr('Run now')} aria-label={tr('Run {name} now', { name: j.name })} disabled={!canManage || run.isPending || j.status === 'Running'} onClick={() => void fb.run(run.mutateAsync({ id: j.id })).then((t) => t && setTask(t))} className={icon}>
                        <Play className="h-[0.75rem] w-[0.75rem]" />
                      </button>
                      <button type="button" title={tr('Edit')} aria-label={tr('Edit {name}', { name: j.name })} disabled={!canManage} onClick={() => setDialog({ kind: 'edit', id: j.id })} className={icon}>
                        <Pencil className="h-[0.75rem] w-[0.75rem]" />
                      </button>
                      <button type="button" title={tr('Delete')} aria-label={tr('Delete {name}', { name: j.name })} disabled={!canManage} onClick={() => setDialog({ kind: 'delete', job: j })} className={`${icon} hover:!text-red-400`}>
                        <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {!jobs.length && (
              <tr>
                <td colSpan={4} className="py-[1.2rem] text-center text-ink-2">
                  {tr('No backup jobs yet. Create one to back up folders on a schedule.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'new' && <BackupJobDialog onClose={() => setDialog(null)} onSave={(j) => save.mutateAsync(j).then(() => fb.setNotice(tr('Backup job “{name}” created. Use Run now to take the first backup.', { name: j.name })))} />}
      {dialog?.kind === 'edit' && editing && <BackupJobDialog job={editing} onClose={() => setDialog(null)} onSave={(j) => save.mutateAsync({ ...j, id: editing.id }).then(() => fb.setNotice(tr('Backup job “{name}” saved.', { name: j.name })))} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={tr('Delete backup job')}
          body={
            <>
              {tr('Delete')} <b className="text-white">{dialog.job.name}</b>{tr('? Its schedule stops; the archives it already wrote are kept.')}
            </>
          }
          confirm={tr('Delete Job')}
          onClose={() => setDialog(null)}
          onConfirm={() => del.mutateAsync({ id: dialog.job.id }).then(() => fb.setNotice(tr('Backup job “{name}” deleted.', { name: dialog.job.name })))}
        />
      )}
      {task && <HostTaskDialog title={task.title} taskId={task.id} onClose={() => setTask(null)} onDone={(t) => (t.state === 'done' ? fb.setNotice(tr('{title}: finished.', { title: t.title })) : fb.setError(tr('{title}: failed. Open the log for details.', { title: t.title })))} />}
    </Panel>
  );
}
