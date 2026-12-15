// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText, Trash, RotateCcw } from 'lucide-react';
import type { BackupHistory, HostTask } from '@servix/types';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { useCreateBackup } from '../api/actions/use-create-backup';
import { useDeleteBackup } from '../api/actions/use-delete-backup';
import { useRestoreBackup } from '../api/actions/use-restore-backup';
import { useRestorePlan } from '../api/queries';
import { Panel } from '@/features/server/settings/components/panel';
import { Btn } from '@/features/server/settings/components/btn';
import { useFeedback } from '../../use-feedback';
import { t as tr } from '@/lib/i18n';

const TYPE_COLORS: Record<string, string> = {
  Full: 'bg-purple-500/20 text-purple-400 border border-purple-500/30',
  Incremental: 'bg-green-500/20 text-green-400 border border-green-500/30',
  Snapshot: 'bg-cyan-400/20 text-cyan-400 border border-cyan-400/30',
  DB: 'bg-orange-500/20 text-orange-400 border border-orange-500/30',
  VM: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
};

const TYPE_ABBR: Record<string, string> = {
  Full: 'Full',
  Incremental: 'Inc',
  Snapshot: 'Snap',
  DB: 'DB',
  VM: 'VM',
};

type Row = { id: string; source: string; name: string };

/** Real archives and snapshots on this server. Restore and delete ask first and act on the host. */
export function RecentBackups({ backups, title = 'Recent Backups', hideViewAll = false, canManage, onViewAll }: { backups: BackupHistory[]; title?: string; hideViewAll?: boolean; canManage: boolean; onViewAll?: () => void }) {
  const fb = useFeedback();
  const del = useDeleteBackup();
  const restore = useRestoreBackup();
  const create = useCreateBackup();
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'restore'; row: Row } | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  // What the restore will do is asked from the server first; the question is put with its answer.
  const plan = useRestorePlan(confirm?.kind === 'restore' ? confirm.row : null);

  return (
    <Panel
      icon={FileText}
      title={title}
      actions={
        <div className="flex gap-2">
          {(title === 'Snapshots' || title === 'All Backups') && (
            <Btn onClick={() => void fb.run(create.mutateAsync({})).then((t) => t && setTask(t))} disabled={!canManage || create.isPending}>
              {create.isPending ? tr('Starting…') : tr('Create Snapshot')}
            </Btn>
          )}
          {!hideViewAll && onViewAll && <Btn onClick={onViewAll}>{tr('View All Backups')}</Btn>}
        </div>
      }
      bodyClassName="px-[0.9rem] pb-[0.9rem]"
      className="flex-1 h-full min-h-0"
    >
      <div className="overflow-auto min-h-0 flex-1">
        <table className="w-full text-left text-[0.75rem]">
          <thead>
            <tr className="border-b border-white/5 text-ink-2">
              <th className="py-[0.5rem] font-medium w-[2rem]">#</th>
              <th className="py-[0.5rem] font-medium w-[3.5rem]">{tr('Type')}</th>
              <th className="py-[0.5rem] font-medium">{tr('Name')}</th>
              <th className="py-[0.5rem] font-medium w-[5rem]">{tr('Size')}</th>
              <th className="py-[0.5rem] font-medium w-[9rem]">{tr('Date & Time')}</th>
              <th className="py-[0.5rem] font-medium w-[5rem]">{tr('Status')}</th>
              <th className="py-[0.5rem] font-medium text-right w-[6rem]">{tr('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {backups.map((b, i) => (
              <tr key={b.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="py-[0.5rem] text-ink-2">{i + 1}</td>
                <td className="py-[0.5rem]">
                  <span className={`rounded-[0.2rem] px-[0.3rem] py-[0.1rem] text-[0.65rem] ${TYPE_COLORS[b.type] || 'bg-white/10 text-white'}`}>
                    {TYPE_ABBR[b.type] || b.type}
                  </span>
                </td>
                <td className="py-[0.5rem] text-white">{b.name}</td>
                <td className="py-[0.5rem] text-ink-2">{b.size}</td>
                <td className="py-[0.5rem] text-ink-2">{b.date}</td>
                <td className="py-[0.5rem]">
                  <div className="flex items-center gap-[0.3rem]">
                    <div className={`h-[0.4rem] w-[0.4rem] rounded-full ${b.status === 'Success' ? 'bg-green-500' : b.status === 'Failed' ? 'bg-red-500' : 'bg-amber-500'}`} />
                    <span className={b.status === 'Success' ? 'text-green-500' : b.status === 'Failed' ? 'text-red-500' : 'text-amber-500'}>{b.status}</span>
                  </div>
                </td>
                <td className="py-[0.5rem] text-right">
                  <div className="flex items-center justify-end gap-[0.25rem]">
                    {/* A Btrfs snapshot is put back by hand (at boot, or by mounting it): no button that could only fail. */}
                    {b.source !== 'btrfs' && (
                      <button type="button" aria-label={tr('Restore {name}', { name: b.name })} disabled={!canManage || !b.source || restore.isPending} onClick={() => b.source && setConfirm({ kind: 'restore', row: { id: b.id, source: b.source, name: b.name } })} title={tr('Restore')} className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded border border-line bg-panel hover:bg-white/10 text-ink-2 transition-colors disabled:opacity-50">
                        <RotateCcw className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    )}
                    <button type="button" aria-label={tr('Delete {name}', { name: b.name })} disabled={!canManage || !b.source || del.isPending} onClick={() => b.source && setConfirm({ kind: 'delete', row: { id: b.id, source: b.source, name: b.name } })} title={tr('Delete')} className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded border border-line bg-panel hover:bg-red-500/20 hover:text-red-400 text-ink-2 transition-colors disabled:opacity-50">
                      <Trash className="h-[0.8rem] w-[0.8rem]" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!backups.length && (
              <tr>
                <td colSpan={7} className="py-[1.2rem] text-center text-ink-2">
                  {tr('Nothing here yet. Create a backup job and run it, or take a snapshot.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title={tr('Delete backup')}
          body={<>{tr('Permanently delete')} <b className="text-white">{confirm.row.name}</b> {tr('from this server?')}</>}
          confirm={tr('Delete Backup')}
          onClose={() => setConfirm(null)}
          onConfirm={() => del.mutateAsync({ id: confirm.row.id, source: confirm.row.source }).then(() => fb.setNotice(tr('Deleted {name}.', { name: confirm.row.name })))}
        />
      )}
      {confirm?.kind === 'restore' && plan.error && (
        <ConfirmDialog title={tr('Restore backup')} body={plan.error.message} confirm={tr('Close')} onClose={() => setConfirm(null)} onConfirm={async () => undefined} />
      )}
      {confirm?.kind === 'restore' && plan.data && (
        <ConfirmDialog
          title={tr('Restore backup')}
          body={
            <>
              {tr('Restore')} <b className="text-white">{confirm.row.name}</b>?{' '}
              {plan.data.effect === 'overwrite' && tr('The files in these folders are overwritten with the versions in this backup:')}
              {plan.data.effect === 'extract' && tr('It is unpacked into a folder of its own; nothing on the server is overwritten:')}
              {plan.data.effect === 'system' && tr('The whole system goes back to this snapshot: system files changed since then are overwritten, and the server may need a restart.')}
              {plan.data.effect === 'rollback' &&
                (plan.data.items.length
                  ? tr('{dataset} goes back to this snapshot: everything written to it since then is lost, and these newer snapshots and clones are destroyed:', { dataset: plan.data.to ?? '' })
                  : tr('{dataset} goes back to this snapshot: everything written to it since then is lost. No newer snapshot is destroyed.', { dataset: plan.data.to ?? '' }))}
              {plan.data.effect === 'extract' && <span className="mt-[0.5rem] block font-mono text-[0.78rem] text-white">{plan.data.to}</span>}
              {plan.data.items.length > 0 && (
                <span className="scrollbar-thin mt-[0.5rem] block max-h-[10rem] overflow-y-auto font-mono text-[0.78rem] text-white">
                  {plan.data.items.map((i) => (
                    <span key={i} className="block truncate">
                      {i}
                    </span>
                  ))}
                </span>
              )}
            </>
          }
          confirm={tr('Restore')}
          onClose={() => setConfirm(null)}
          onConfirm={() => restore.mutateAsync({ id: confirm.row.id, source: confirm.row.source }).then(setTask)}
        />
      )}
      {task && <HostTaskDialog title={task.title} taskId={task.id} onClose={() => setTask(null)} onDone={(t) => (t.state === 'done' ? fb.setNotice(tr('{title}: finished.', { title: t.title })) : fb.setError(tr('{title}: failed. Open the log for details.', { title: t.title })))} />}
    </Panel>
  );
}
