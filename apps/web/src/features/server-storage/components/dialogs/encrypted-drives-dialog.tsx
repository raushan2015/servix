// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown, Lock, LockOpen } from 'lucide-react';
import { useState } from 'react';
import type { EncryptedDrive, HostTask } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { Badge } from '@/features/server/settings/components/status-dot';
import { useInstallEncryption } from '../../api/actions/use-install-encryption';
import { useLockDrive } from '../../api/actions/use-lock-drive';
import { useUnlockDrive } from '../../api/actions/use-unlock-drive';
import { useEncryptedDrives } from '../../api/queries';
import { bytes } from '../../storage-format';
import { EncryptDriveForm } from './encrypt-drive-form';
import { EncryptedDriveManage } from './encrypted-drive-manage';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.55rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] text-[0.74rem] text-white placeholder:text-subtle';

/** Encrypted drives (LUKS): encrypt a free drive, unlock and lock it, and manage its passphrase. */
export function EncryptedDrivesDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const list = useEncryptedDrives(true);
  const install = useInstallEncryption();
  const unlock = useUnlockDrive();
  const lock = useLockDrive();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [pass, setPass] = useState<Record<string, string>>({});
  const [task, setTask] = useState<HostTask | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = list.data;
  const report = <T,>(p: Promise<T>, done: string | ((r: T) => string), fallback: string) => {
    setError(undefined);
    setNotice(undefined);
    return p.then(
      (r) => (setNotice(typeof done === 'function' ? done(r) : done), true),
      (e: Error) => (e.message !== 'Cancelled' && setError(e.message || fallback), false),
    );
  };
  const where = (x: EncryptedDrive) => (x.system ? 'Holds the running system' : x.unlocked ? (x.mountPoint ? `Unlocked · ${x.mountPoint}${x.usedBytes != null && x.freeBytes != null ? ` · ${bytes(x.usedBytes)} used, ${bytes(x.freeBytes)} free` : ''}` : `Unlocked · not mounted${x.fsType ? ` (${x.fsType})` : ''}`) : `Locked${x.savedMountPoint ? ` · appears at ${x.savedMountPoint}` : ''}`);

  if (task) return <HostTaskDialog title={task.title} taskId={task.id} onDone={() => void list.refetch()} onClose={() => setTask(null)} />;
  return (
    <Dialog
      title={t('Encrypted Drives')}
      subtitle={t('Drives whose contents cannot be read without a passphrase (LUKS) — for data that must stay private when a drive is lost, returned or thrown away.')}
      width="54rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[0.5rem]">
          <span className="text-[0.74rem] text-ink-2">{t('A lost passphrase cannot be recovered. Keep it somewhere safe.')}</span>
          <div className="flex gap-[0.5rem]">
            {d?.installed && !adding && (
              <Btn variant="primary" disabled={!canManage} onClick={() => setAdding(true)}>
                {t('Encrypt a drive')}
              </Btn>
            )}
            <Btn onClick={onClose}>{t('Close')}</Btn>
          </div>
        </div>
      }
    >
      <div className="flex min-h-[16rem] flex-col gap-[0.7rem] text-[0.8rem]">
        {list.isLoading && <p className="text-ink-2">{t('Looking for encrypted drives…')}</p>}
        {list.error && <p className="text-red">{(list.error as Error).message}</p>}
        {d && !d.installed && (
          <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
            <span className="min-w-0 flex-1">{t('The encryption tool (cryptsetup) is not installed on this server.')}</span>
            <Btn
              variant="primary"
              disabled={!canManage || install.isPending}
              onClick={() => {
                setError(undefined);
                install.mutateAsync({}).then(setTask).catch((e: Error) => e.message !== 'Cancelled' && setError(e.message || t('The installation could not start')));
              }}
            >
              {t('Install cryptsetup')}
            </Btn>
          </div>
        )}
        {d?.installed && adding && (
          <EncryptDriveForm
            candidates={d.candidates}
            autoUnlockSupported={d.autoUnlockSupported}
            onDone={(device, mp) => {
              setNotice(t('{device} is encrypted, unlocked and mounted at {mp}.', { device, mp }));
              setError(undefined);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
        {d?.installed && d.drives.length === 0 && !adding && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">{t('This server has no encrypted drive. Encrypt a free drive or partition to keep what is on it private.')}</p>}
        {d && d.drives.length > 0 && (
          <div className="rounded-[0.4rem] border border-line">
            {d.drives.map((x) => (
              <div key={x.device} className="border-b border-white/5 last:border-0">
                <div className="flex items-center gap-[0.7rem] px-[0.7rem] py-[0.5rem]">
                  {x.unlocked ? <LockOpen className="h-[1rem] w-[1rem] shrink-0 text-green" /> : <Lock className="h-[1rem] w-[1rem] shrink-0 text-amber" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-white">
                      <span className="font-mono">{x.device}</span> <span className="text-ink-2">· {x.description} · {bytes(x.sizeBytes)}</span>
                    </span>
                    <span className="block truncate text-[0.72rem] text-ink-2" title={where(x)}>
                      {where(x)}
                    </span>
                  </span>
                  {x.autoUnlock && <Badge tone="blue">{t('Opens at start-up')}</Badge>}
                  {!x.system && !x.unlocked && (
                    <form
                      className="inline-flex gap-[0.4rem]"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void report(
                          unlock.mutateAsync({ device: x.device, passphrase: pass[x.device] ?? '' }),
                          (r) => (r.mountPoint ? `${x.device} is unlocked and mounted at ${r.mountPoint}.` : `${x.device} is unlocked.`),
                          t('The drive could not be unlocked'),
                        ).then((ok) => ok && setPass((p) => ({ ...p, [x.device]: '' })));
                      }}
                    >
                      <input aria-label={t('Passphrase of {device}', { device: x.device })} type="password" autoComplete="off" value={pass[x.device] ?? ''} onChange={(e) => setPass((p) => ({ ...p, [x.device]: e.target.value }))} placeholder={t('Passphrase')} className={`${FIELD} w-[10rem]`} />
                      <Btn type="submit" size="xs" variant="primary" disabled={!canManage || (pass[x.device] ?? '').length < 8 || unlock.isPending}>
                        {unlock.isPending ? t('Unlocking…') : t('Unlock')}
                      </Btn>
                    </form>
                  )}
                  {!x.system && x.unlocked && (
                    <Btn size="xs" disabled={!canManage || lock.isPending} onClick={() => void report(lock.mutateAsync({ device: x.device }), t('{device} is locked. Its contents cannot be read until it is unlocked again.', { device: x.device }), t('The drive could not be locked'))}>
                      {t('Lock')}
                    </Btn>
                  )}
                  {!x.system && (
                    <button type="button" aria-label={t('More for {device}', { device: x.device })} aria-expanded={open === x.device} disabled={!canManage} onClick={() => setOpen(open === x.device ? null : x.device)} className="text-ink-2 hover:text-white disabled:opacity-40">
                      <ChevronDown className={`h-[1rem] w-[1rem] transition-transform ${open === x.device ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {open === x.device && !x.system && <EncryptedDriveManage drive={x} autoUnlockSupported={d.autoUnlockSupported} report={report} />}
              </div>
            ))}
          </div>
        )}
        {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
        {error && <p className="text-[0.76rem] text-red">{error}</p>}
      </div>
    </Dialog>
  );
}
