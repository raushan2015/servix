// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask, NfsExport } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { useInstallNfsServer } from '../../api/actions/use-install-nfs-server';
import { useRemoveNfsExport } from '../../api/actions/use-remove-nfs-export';
import { useSetNfsServer } from '../../api/actions/use-set-nfs-server';
import { useNfsExports } from '../../api/queries';
import { NfsExportForm } from './nfs-export-form';
import { t } from '@/lib/i18n';

const SQUASH = { root: null, all: 'everyone counts as nobody', none: "the other machine's root is trusted" } as const;

/** NFS shares: this server's own folders, offered to other machines over NFS. */
export function NfsExportsDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const list = useNfsExports(true);
  const install = useInstallNfsServer();
  const remove = useRemoveNfsExport();
  const server = useSetNfsServer();
  const [form, setForm] = useState<{ edit?: NfsExport } | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = list.data;
  const act = (p: Promise<unknown>, done: string, fallback: string) => {
    setError(undefined);
    setNotice(undefined);
    p.then(() => setNotice(done)).catch((e: Error) => e.message !== 'Cancelled' && setError(e.message || fallback));
  };
  const state = (x: NfsExport) => (!x.exists ? { tone: 'red' as const, label: t('Folder missing') } : x.active ? { tone: 'green' as const, label: t('Shared') } : { tone: 'gray' as const, label: t('Not offered') });
  const address = d?.addresses[0] ?? 'this-server';
  const example = d?.exports.find((x) => x.active) ?? d?.exports[0];

  if (task) return <HostTaskDialog title={task.title} taskId={task.id} onDone={() => void list.refetch()} onClose={() => setTask(null)} />;
  return (
    <Dialog
      title={t('NFS Shares')}
      subtitle={t('Folders of this server that other machines — Linux, macOS, a NAS, a hypervisor — mount over the network.')}
      width="54rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[0.5rem]">
          <span className="min-w-0 truncate text-[0.74rem] text-ink-2">{t('For Windows PCs, use SMB Shares. NFS answers on TCP port 2049 — allow it under Security when the firewall is on.')}</span>
          <div className="flex gap-[0.5rem]">
            {d?.installed && !form && (
              <Btn variant="primary" disabled={!canManage} onClick={() => setForm({})}>
                {t('Share a folder')}
              </Btn>
            )}
            <Btn onClick={onClose}>{t('Close')}</Btn>
          </div>
        </div>
      }
    >
      <div className="flex min-h-[16rem] flex-col gap-[0.7rem] text-[0.8rem]">
        {list.isLoading && <p className="text-ink-2">{t("Reading the server's NFS shares…")}</p>}
        {list.error && <p className="text-red">{(list.error as Error).message}</p>}
        {d && !d.installed && (
          <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
            <span className="min-w-0 flex-1">{t('The NFS server is not installed on this server.')}</span>
            <Btn
              variant="primary"
              disabled={!canManage || install.isPending}
              onClick={() => {
                setError(undefined);
                install.mutateAsync({}).then(setTask).catch((e: Error) => e.message !== 'Cancelled' && setError(e.message || t('The installation could not start')));
              }}
            >
              {t('Install NFS server')}
            </Btn>
          </div>
        )}
        {d?.installed && (
          <div className="flex items-center gap-[0.7rem]">
            <StatusDot tone={d.running ? 'green' : 'gray'}>{d.running ? t('NFS server is running') : t('NFS server is stopped')}</StatusDot>
            <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2" title={d.connected.join(', ')}>
              {d.running && (d.connected.length ? t('{length} machine{v2} connected: {v3}', { length: d.connected.length, v2: d.connected.length === 1 ? '' : 's', v3: d.connected.join(', ') }) : t('No machine is connected'))}
            </span>
            <Btn size="xs" disabled={!canManage || server.isPending} onClick={() => act(server.mutateAsync({ on: !d.running }), d.running ? t('The NFS server was stopped; it stays off after a restart.') : t('The NFS server is running and starts with the server.'), t('The NFS server could not be switched'))}>
              {d.running ? t('Stop') : t('Start')}
            </Btn>
          </div>
        )}
        {d?.installed && form && (
          <NfsExportForm
            key={form.edit?.path ?? 'new'}
            initial={form.edit}
            onSaved={(p) => {
              setNotice(t('{p} is shared over NFS.', { p }));
              setError(undefined);
              setForm(null);
            }}
            onCancel={() => setForm(null)}
          />
        )}
        {d?.installed && d.exports.length === 0 && !form && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">{t('No folder is shared over NFS yet. Share one to let other machines mount it as if it were their own.')}</p>}
        {d && d.exports.length > 0 && (
          <div className="rounded-[0.4rem] border border-line">
            {d.exports.map((x) => {
              const s = state(x);
              return (
                <div key={x.path} className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.5rem] last:border-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-white" title={x.path}>
                      {x.path}
                    </span>
                    <span className="block truncate text-[0.72rem] text-ink-2" title={x.clients.map((c) => `${c.host} (${c.readOnly ? 'read-only' : 'read and write'})`).join(', ')}>
                      {x.clients.map((c) => `${c.host === '*' ? 'everyone' : c.host} · ${c.readOnly ? 'read-only' : 'read and write'}`).join(',  ')}
                      {SQUASH[x.squash] ? ` — ${SQUASH[x.squash]}` : ''}
                      {!x.ours ? t(' — from /etc/exports') : ''}
                    </span>
                  </span>
                  <StatusDot tone={s.tone} className="w-[7.5rem] text-[0.74rem]">
                    {s.label}
                  </StatusDot>
                  <span className="inline-flex w-[11rem] justify-end gap-[0.4rem]">
                    <Btn size="xs" disabled={!canManage || !x.ours} title={x.ours ? undefined : t('Not shared from this page: change its line in /etc/exports (Configuration Files)')} onClick={() => setForm({ edit: x })}>
                      {t('Change')}
                    </Btn>
                    <Btn size="xs" variant="danger" disabled={!canManage || !x.ours || remove.isPending} title={x.ours ? t('The folder and its files stay') : t('Not shared from this page: remove its line from /etc/exports (Configuration Files)')} onClick={() => act(remove.mutateAsync({ path: x.path }), t('{path} is no longer shared. The folder and its files are untouched.', { path: x.path }), t('The share could not be removed'))}>
                      {t('Stop sharing')}
                    </Btn>
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {d?.running && example && (
          <p className="text-[0.74rem] text-ink-2">
            {t('On the other machine:')} <span className="font-mono text-white select-all">{t('sudo mount -t nfs {address}:{v2} /mnt/{v3}', { address, v2: example.path.replace(/ /g, '\\040'), v3: example.path.split('/').pop()?.replace(/ /g, '_') })}</span>
          </p>
        )}
        {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
        {error && <p className="text-[0.76rem] text-red">{error}</p>}
      </div>
    </Dialog>
  );
}
