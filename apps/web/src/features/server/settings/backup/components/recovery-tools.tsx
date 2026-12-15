// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { ChevronRight, FileCode2, Monitor, RotateCcw, ShieldCheck, Loader2 } from 'lucide-react';
import type { HostTask } from '@servix/types';
import { Panel } from '@/features/server/settings/components/panel';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { Dialog } from '@/components/form/dialog';
import { useServerApi } from '@/lib/use-server-api';
import { useFeedback } from '../../use-feedback';
import { t as tr } from '@/lib/i18n';

const TOOL_BUTTON =
  'flex w-full items-start gap-[0.6rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.6rem] text-left transition-colors hover:bg-white/[0.04]';

export function RecoveryTools({ recoveryReady, onRestore }: { recoveryReady?: boolean; onRestore?: () => void }) {
  const fb = useFeedback();
  const { api: serverApi, can } = useServerApi();
  const canManage = can('storage:manage');
  const [dialog, setDialog] = useState<'restore' | 'media' | 'system' | null>(null);
  const [testing, setTesting] = useState(false);
  const [task, setTask] = useState<HostTask | null>(null);
  const [iso, setIso] = useState('');
  const [device, setDevice] = useState('');
  const [configBackups, setConfigBackups] = useState<{ path: string; at: string }[]>([]);

  // The Restore tab lists every backup with its restore action; the note is for hosts whose backups another tool owns.
  const openRestore = () => (onRestore ? onRestore() : setDialog('restore'));

  const openSystemRestore = () => {
    setDialog('system');
    // Real list of the agent's own config-file backups (…/.servix-bak on /etc).
    void serverApi<{ path: string; at: string }[]>('/server/config-files/backups')
      .then(setConfigBackups)
      .catch(() => setConfigBackups([]));
  };

  const runTest = async () => {
    setTesting(true);
    try {
      const r = await serverApi<{ ok: boolean; message: string }>('/server/backup/test', {
        method: 'POST',
        body: '{}',
        targetResource: 'backup',
        remoteActionLabel: 'Test backup recovery',
      });
      r.ok ? fb.setNotice(r.message) : fb.setError(r.message);
    } catch (e) {
      fb.setError((e as Error).message || tr('Backup verification failed'));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Panel icon={ShieldCheck} title={tr('Recovery Tools')} className="flex-1 h-full min-h-0" bodyClassName="overflow-auto min-h-0 px-[0.9rem] pb-[0.9rem]">
      {task && <HostTaskDialog title={task.title} taskId={task.id} onDone={() => setTask(null)} onClose={() => setTask(null)} />}

      {dialog === 'restore' && (
        <Dialog title={tr('Restore from Backup')} subtitle={tr("What the host's real backup state supports right now.")} width="40rem" onClose={() => setDialog(null)} footer={<Btn onClick={() => setDialog(null)}>{tr('Close')}</Btn>}>
          <div className="flex flex-col gap-3 text-sm text-ink-2">
            {recoveryReady ? (
              <p>{tr('The installed backup tool manages its own restores. Run it on the server (or via the Terminal page):')}</p>
            ) : (
              <p>
                {tr('No backup tool (restic, borg, timeshift…) is installed on this server — /var/backups only holds package-state copies that')} <span className="text-white">{tr('dpkg')}</span> {tr('and')} <span className="text-white">{tr('apt')}</span> {tr('rotate automatically.')}
              </p>
            )}
            <ul className="ml-4 list-disc space-y-1">
              <li>{tr('restic:')} <code className="font-mono text-[0.7rem]">restic restore (latest) --target /</code></li>
              <li>{tr('borg:')} <code className="font-mono text-[0.7rem]">borg extract repo::archive</code></li>
              <li>{tr('timeshift:')} <code className="font-mono text-[0.7rem]">timeshift --restore</code></li>
              <li>{tr('dpkg state:')} <code className="font-mono text-[0.7rem]">cp /var/backups/dpkg.status.0 /var/lib/dpkg/status</code></li>
            </ul>
          </div>
        </Dialog>
      )}

      {dialog === 'media' && (
        <Dialog
          title={tr('Create Recovery Media')}
          subtitle={tr('Write a bootable ISO to a USB disk — the whole target disk is erased.')}
          width="40rem"
          onClose={() => setDialog(null)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setDialog(null)}>{tr('Cancel')}</Btn>
              <Btn
                variant="primary"
                disabled={!canManage || !iso || !device}
                onClick={() =>
                  serverApi<HostTask>('/server/backup/recovery-media', {
                    method: 'POST',
                    body: JSON.stringify({ iso, device }),
                    requiresStepUp: true,
                    targetResource: device,
                    remoteActionLabel: `Write recovery media to ${device}`,
                  })
                    .then((t) => {
                      setTask(t);
                      setDialog(null);
                    })
                    .catch((e: Error) => fb.setError(e.message || tr('Could not start')))
                }
              >
                {tr('Write (erases')} {device || tr('the target')})
              </Btn>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            <label className="text-sm text-ink-2">
              {tr('ISO image on this server')}
              <input value={iso} onChange={(e) => setIso(e.target.value)} placeholder={tr('/root/rescue.iso')} className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 font-mono text-xs text-white" />
            </label>
            <label className="text-sm text-ink-2">
              {tr('Target disk (whole disk — not a partition)')}
              <input value={device} onChange={(e) => setDevice(e.target.value)} placeholder={tr('/dev/sdb')} className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 font-mono text-xs text-white" />
            </label>
            <p className="text-xs text-amber">{tr('This runs dd on the host. Everything on the target disk is destroyed.')}</p>
          </div>
        </Dialog>
      )}

      {dialog === 'system' && (
        <Dialog
          title={tr('System Restore')}
          subtitle={tr('Files Servix backed up before you edited them (.servix-bak on /etc).')}
          width="44rem"
          onClose={() => setDialog(null)}
          footer={<Btn onClick={() => setDialog(null)}>{tr('Close')}</Btn>}
        >
          <div className="max-h-[22rem] overflow-y-auto">
            {configBackups.length === 0 ? (
              <p className="p-4 text-center text-sm text-ink-2">{tr('No configuration backups yet — edit a file on the Configuration Files page first.')}</p>
            ) : (
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-line-soft">
                  {configBackups.map((b) => (
                    <tr key={b.path}>
                      <td className="py-2 font-mono text-xs text-white">{b.path}</td>
                      <td className="py-2 text-xs text-ink-2">{b.at ? new Date(b.at).toLocaleString() : '—'}</td>
                      <td className="py-2 text-right">
                        <Btn
                          disabled={!canManage}
                          onClick={() =>
                            serverApi('/server/config-files/restore', {
                              method: 'POST',
                              body: JSON.stringify({ path: b.path }),
                              requiresStepUp: true,
                              targetResource: b.path,
                              remoteActionLabel: `Restore config backup ${b.path}`,
                            })
                              .then(() => {
                                fb.setNotice(tr('{path} restored', { path: b.path }));
                                setDialog(null);
                              })
                              .catch((e: Error) => fb.setError(e.message || tr('Restore failed')))
                          }
                        >
                          {tr('Restore')}
                        </Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Dialog>
      )}

      <div className="grid grid-cols-2 gap-[0.5rem]">
        <button className={TOOL_BUTTON} onClick={openRestore}>
          <div className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
            <RotateCcw className="h-[1rem] w-[1rem]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-[0.1rem] text-[0.75rem] font-medium text-white">{tr('Restore from Backup')}</div>
            <div className="text-[0.65rem] leading-[0.9rem] text-ink-2">{tr('Restore files, databases, or entire systems from backups.')}</div>
          </div>
          <ChevronRight className="mt-[0.2rem] h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
        </button>

        <button className={TOOL_BUTTON} onClick={() => setDialog('media')}>
          <div className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-blue-400">
            <FileCode2 className="h-[1rem] w-[1rem]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-[0.1rem] text-[0.75rem] font-medium text-white">{tr('Create Recovery Media')}</div>
            <div className="text-[0.65rem] leading-[0.9rem] text-ink-2">{tr('Create a bootable recovery USB for disaster recovery.')}</div>
          </div>
          <ChevronRight className="mt-[0.2rem] h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
        </button>

        <button className={TOOL_BUTTON} onClick={openSystemRestore}>
          <div className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-purple-400">
            <Monitor className="h-[1rem] w-[1rem]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-[0.1rem] text-[0.75rem] font-medium text-white">{tr('System Restore')}</div>
            <div className="text-[0.65rem] leading-[0.9rem] text-ink-2">{tr('Recover system configuration and settings.')}</div>
          </div>
          <ChevronRight className="mt-[0.2rem] h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
        </button>

        <button className={TOOL_BUTTON} onClick={() => void runTest()} disabled={testing}>
          <div className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full bg-green/10 text-green">
            {testing ? <Loader2 className="h-[1rem] w-[1rem] animate-spin" /> : <ShieldCheck className="h-[1rem] w-[1rem]" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-[0.1rem] text-[0.75rem] font-medium text-white">{tr('Test Recovery')}</div>
            <div className="text-[0.65rem] leading-[0.9rem] text-ink-2">{tr('Verify backups by performing test restoration.')}</div>
          </div>
          <ChevronRight className="mt-[0.2rem] h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
        </button>
      </div>
    </Panel>
  );
}
