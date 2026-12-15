// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Cloud, FileText, RefreshCcw, TriangleAlert } from 'lucide-react';
import type { BackupOverviewData } from '@servix/types';
import { Panel } from '@/features/server/settings/components/panel';
import { Btn } from '@/features/server/settings/components/btn';
import { Dialog } from '@/components/form/dialog';
import { Toggle } from '@/components/form/toggle';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries, useServerApi } from '@/lib/use-server-api';
import { useFeedback } from '../../use-feedback';
import { t as tr } from '@/lib/i18n';

/** Disaster Recovery — off-site target, replication and the recovery plan, persisted on the host. */
export function DisasterRecovery({ config }: { config: BackupOverviewData['disasterRecovery'] }) {
  const fb = useFeedback();
  const { can } = useServerApi();
  const canManage = can('storage:manage');
  const [open, setOpen] = useState(false);
  const [offsite, setOffsite] = useState(config.offsiteEnabled);
  const [target, setTarget] = useState(config.offsiteTarget);
  const [replication, setReplication] = useState(config.replicationEnabled);
  const [plan, setPlan] = useState(config.plan);
  // Start from what is saved each time the dialog opens.
  const show = () => {
    setOffsite(config.offsiteEnabled);
    setTarget(config.offsiteTarget);
    setReplication(config.replicationEnabled);
    setPlan(config.plan);
    setOpen(true);
  };

  const test = useScopedMutation<string, { ok: boolean; message: string }>(
    (serverId, targetPath) =>
      serverAwareApi<{ ok: boolean; message: string }>(serverId, '/server/backup/dr/test', {
        method: 'POST',
        body: JSON.stringify({ target: targetPath }),
        requiresStepUp: true,
        targetResource: targetPath,
        remoteActionLabel: `Test disaster recovery target ${targetPath}`,
      }),
    () => undefined,
    {
      onSuccess: (r) => (r.ok ? fb.setNotice(r.message) : fb.setError(r.message)),
      onError: (e: Error) => fb.setError(e.message || tr('Could not test the target')),
    },
  );

  const save = useScopedMutation<{ offsiteEnabled: boolean; offsiteTarget: string; replicationEnabled: boolean; plan: string }, unknown>(
    (serverId, v) =>
      serverAwareApi(serverId, '/server/backup/dr', {
        method: 'POST',
        body: JSON.stringify(v),
        requiresStepUp: true,
        targetResource: v.offsiteTarget || 'disaster-recovery',
        remoteActionLabel: 'Save disaster recovery settings',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'backup']]),
    {
      onSuccess: () => {
        fb.setNotice(tr('Disaster recovery plan saved'));
        setOpen(false);
      },
      onError: (e: Error) => fb.setError(e.message || tr('Could not save')),
    },
  );

  return (
    <Panel
      icon={TriangleAlert}
      title={tr('Disaster Recovery')}
      subtitle={tr('Configure off-site backups and disaster recovery strategy.')}
      actions={canManage ? <Btn onClick={show}>{tr('Configure DR')}</Btn> : undefined}
      bodyClassName="px-[0.9rem] pb-[0.9rem]"
      className="flex-1 h-full min-h-0"
    >
      {open && (
        <Dialog
          title={tr('Configure Disaster Recovery')}
          subtitle={tr('After every backup job, the new archive is sent to the off-site target. The plan is your own note for the day this server has to be rebuilt.')}
          width="40rem"
          onClose={() => setOpen(false)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setOpen(false)}>{tr('Cancel')}</Btn>
              <Btn variant="primary" disabled={save.isPending || ((offsite || replication) && !target.trim())} onClick={() => save.mutate({ offsiteEnabled: offsite || replication, offsiteTarget: target.trim(), replicationEnabled: replication, plan })}>
                {save.isPending ? tr('Saving…') : tr('Save')}
              </Btn>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between text-sm text-ink-2">
              <span>{tr('Off-site backup')} {offsite ? '(enabled)' : '(disabled)'}</span>
              <Toggle checked={offsite} onChange={setOffsite} label={tr('Off-site backup')} />
            </div>
            <label className="text-sm text-ink-2">
              {tr("Off-site target — a folder on another disk or share (/mnt/usb/backups), an rsync target (user@host:/path, root's SSH key) or an rclone remote (remote:bucket/path)")}
              <span className="mt-1 flex gap-2">
                <input
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder={tr('/mnt/usb/backups')}
                  className="flex h-[2.1rem] min-w-0 flex-1 rounded-[0.35rem] border border-line bg-panel-2 px-2 font-mono text-xs text-white"
                />
                <Btn disabled={!target.trim() || test.isPending} onClick={() => test.mutate(target.trim())}>
                  {test.isPending ? tr('Testing…') : tr('Test')}
                </Btn>
              </span>
            </label>
            <div className="flex items-center justify-between text-sm text-ink-2">
              <span>{tr('Replication')} {replication ? '(enabled)' : '(disabled)'} {tr('— mirror the whole backup folder off-site, removing there what was removed here')}</span>
              <Toggle checked={replication} onChange={setReplication} label={tr('Replication')} />
            </div>
            <label className="text-sm text-ink-2">
              {tr('Recovery plan (the steps to rebuild this server — commands, restore order)')}
              <textarea
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                rows={4}
                placeholder={'1. Install the base OS\n2. Restore /var/backups via restic\n3. Re-import certificates'}
                className="mt-1 w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 py-1 font-mono text-xs text-white"
              />
            </label>
          </div>
        </Dialog>
      )}

      <div className="flex justify-between items-center bg-ink/10 border border-line rounded px-[1rem] py-[0.75rem]">
        <div className="flex items-center gap-[0.6rem]">
          <Cloud className="h-[1.5rem] w-[1.5rem] text-blue-400" />
          <div className="flex flex-col">
            <span className="text-[0.75rem] text-white font-medium">{tr('Off-site Backup')}</span>
            <div className="flex items-center gap-[0.3rem]">
              <div className={`h-[0.4rem] w-[0.4rem] rounded-full ${config.offsiteEnabled ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className={`text-[0.65rem] ${config.offsiteEnabled ? 'text-green-500' : 'text-red-500'}`}>
                {config.offsiteEnabled ? tr('Enabled') : tr('Disabled')}
              </span>
            </div>
          </div>
        </div>

        <div className="w-[1px] h-[2rem] bg-white/10" />

        <div className="flex items-center gap-[0.6rem]">
          <RefreshCcw className="h-[1.5rem] w-[1.5rem] text-emerald-400" />
          <div className="flex flex-col">
            <span className="text-[0.75rem] text-white font-medium">{tr('Replication')}</span>
            <div className="flex items-center gap-[0.3rem]">
              <div className={`h-[0.4rem] w-[0.4rem] rounded-full ${config.replicationEnabled ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className={`text-[0.65rem] ${config.replicationEnabled ? 'text-green-500' : 'text-red-500'}`}>
                {config.replicationEnabled ? tr('Enabled') : tr('Disabled')}
              </span>
            </div>
          </div>
        </div>

        <div className="w-[1px] h-[2rem] bg-white/10" />

        <div className="flex items-center gap-[0.6rem]">
          <FileText className="h-[1.5rem] w-[1.5rem] text-ink-2" />
          <div className="flex flex-col">
            <span className="text-[0.75rem] text-white font-medium">{tr('Recovery Plan')}</span>
            <div className="flex items-center gap-[0.3rem]">
              <div className={`h-[0.4rem] w-[0.4rem] rounded-full ${config.planConfigured ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className={`text-[0.65rem] ${config.planConfigured ? 'text-green-500' : 'text-red-500'}`}>
                {config.planConfigured ? tr('Configured') : tr('Not Configured')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
