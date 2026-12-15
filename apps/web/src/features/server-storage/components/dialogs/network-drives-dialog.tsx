// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask, NetworkDrive, NetworkDriveType } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { Badge, StatusDot } from '@/features/server/settings/components/status-dot';
import { useInstallNetworkDriveTools } from '../../api/actions/use-install-network-drive-tools';
import { useMountNetworkDrive } from '../../api/actions/use-mount-network-drive';
import { useRemoveNetworkDrive } from '../../api/actions/use-remove-network-drive';
import { useUnmountNetworkDrive } from '../../api/actions/use-unmount-network-drive';
import { useNetworkDrives } from '../../api/queries';
import { bytes } from '../../storage-format';
import { NetworkDriveForm } from './network-drive-form';
import { t } from '@/lib/i18n';

const KIND: Record<NetworkDriveType, string> = { nfs: 'NFS', smb: 'SMB' };

/** Network drives: folders shared by another machine (a NAS, a Windows PC), mounted on this server. */
export function NetworkDrivesDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const list = useNetworkDrives(true);
  const mount = useMountNetworkDrive();
  const unmount = useUnmountNetworkDrive();
  const remove = useRemoveNetworkDrive();
  const install = useInstallNetworkDriveTools();
  const [adding, setAdding] = useState(false);
  const [task, setTask] = useState<HostTask | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = list.data;
  const act = (p: Promise<unknown>, done: string, fallback: string) => {
    setError(undefined);
    setNotice(undefined);
    p.then(() => setNotice(done)).catch((e: Error) => e.message !== 'Cancelled' && setError(e.message || fallback));
  };
  const state = (x: NetworkDrive) => (x.stalled ? { tone: 'amber' as const, label: t('Not answering') } : x.mounted ? { tone: 'green' as const, label: t('Mounted') } : { tone: 'gray' as const, label: t('Not mounted') });

  if (task) return <HostTaskDialog title={task.title} taskId={task.id} onDone={() => void list.refetch()} onClose={() => setTask(null)} />;
  return (
    <Dialog
      title={t('Network Drives')}
      subtitle={t('Folders shared by another machine — a NAS, a Windows PC, another server — mounted here and again after every restart.')}
      width="52rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[0.5rem]">
          <span className="text-[0.74rem] text-ink-2">{t("To share this server's own folders, use SMB Shares or Storage › NFS shares.")}</span>
          <div className="flex gap-[0.5rem]">
            {!adding && (
              <Btn variant="primary" disabled={!canManage || !d} onClick={() => setAdding(true)}>
                {t('Add network drive')}
              </Btn>
            )}
            <Btn onClick={onClose}>{t('Close')}</Btn>
          </div>
        </div>
      }
    >
      <div className="flex min-h-[16rem] flex-col gap-[0.7rem] text-[0.8rem]">
        {list.isLoading && <p className="text-ink-2">{t("Reading the server's network drives…")}</p>}
        {list.error && <p className="text-red">{(list.error as Error).message}</p>}
        {d && adding && (
          <NetworkDriveForm
            tools={d.tools}
            installing={install.isPending}
            onInstall={(type) => {
              setError(undefined);
              install.mutateAsync({ type }).then(setTask).catch((e: Error) => e.message !== 'Cancelled' && setError(e.message || t('The installation could not start')));
            }}
            onAdded={(mp) => {
              setNotice(t('The share is mounted at {mp} and will be mounted again after a restart.', { mp }));
              setError(undefined);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
        {d && d.drives.length === 0 && !adding && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">{t('No network drive yet. Add one to use a folder of another machine as if it were on this server.')}</p>}
        {d && d.drives.length > 0 && (
          <div className="rounded-[0.4rem] border border-line">
            {d.drives.map((x) => {
              const s = state(x);
              return (
                <div key={x.mountPoint} className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.5rem] last:border-0">
                  <Badge tone={x.type === 'nfs' ? 'blue' : 'purple'}>{KIND[x.type]}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-white" title={x.source}>
                      {x.source}
                    </span>
                    <span className="block truncate text-[0.72rem] text-ink-2">
                      {x.mountPoint}
                      {x.username ? ` · as ${x.username}` : ''}
                      {x.readOnly ? t(' · read-only') : ''}
                      {x.sizeBytes ? t(' · {v1} of {v2} used', { v1: bytes(x.usedBytes ?? 0), v2: bytes(x.sizeBytes) }) : ''}
                      {!x.persistent ? t(' · until restart') : ''}
                    </span>
                  </span>
                  <StatusDot tone={s.tone} className="w-[7.5rem] text-[0.74rem]">
                    {s.label}
                  </StatusDot>
                  <span className="inline-flex w-[10rem] justify-end gap-[0.4rem]">
                    {x.mounted ? (
                      <Btn size="xs" disabled={!canManage || unmount.isPending} onClick={() => act(unmount.mutateAsync({ mountPoint: x.mountPoint }), t('{mountPoint} was unmounted.', { mountPoint: x.mountPoint }), t('The drive could not be unmounted'))}>
                        {t('Unmount')}
                      </Btn>
                    ) : (
                      <Btn size="xs" variant="primary" disabled={!canManage || mount.isPending} onClick={() => act(mount.mutateAsync({ mountPoint: x.mountPoint }), t('{mountPoint} is mounted.', { mountPoint: x.mountPoint }), t('The drive could not be mounted'))}>
                        {mount.isPending ? t('Mounting…') : t('Mount')}
                      </Btn>
                    )}
                    <Btn
                      size="xs"
                      variant="danger"
                      disabled={!canManage || remove.isPending || (x.persistent && !x.ours)}
                      title={x.persistent && !x.ours ? t('Not set up from this page: remove its line from /etc/fstab (Configuration Files)') : t('Unmount it and forget it, its password included')}
                      onClick={() => act(remove.mutateAsync({ mountPoint: x.mountPoint }), t('{mountPoint} was removed.', { mountPoint: x.mountPoint }), t('The drive could not be removed'))}
                    >
                      {t('Remove')}
                    </Btn>
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {d?.drives.some((x) => x.stalled) && <p className="text-[0.76rem] text-amber">{t('A drive that is not answering belongs to a machine that is off or out of reach. Programs reading from it wait until it is back; unmount it to let them go.')}</p>}
        {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
        {error && <p className="text-[0.76rem] text-red">{error}</p>}
      </div>
    </Dialog>
  );
}
