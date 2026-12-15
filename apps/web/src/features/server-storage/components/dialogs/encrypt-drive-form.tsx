// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { EncryptionOverview } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useEncryptDrive } from '../../api/actions/use-encrypt-drive';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';

/** Pick a free drive, give it a passphrase and a file system: it is erased and comes back encrypted and mounted. */
export function EncryptDriveForm({ candidates, autoUnlockSupported, onDone, onCancel }: { candidates: EncryptionOverview['candidates']; autoUnlockSupported: boolean; onDone: (device: string, mountPoint: string) => void; onCancel: () => void }) {
  const encrypt = useEncryptDrive();
  const [device, setDevice] = useState(candidates[0]?.path ?? '');
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const [fsType, setFsType] = useState<'ext4' | 'xfs' | 'btrfs'>('ext4');
  const [label, setLabel] = useState('');
  const [autoUnlock, setAutoUnlock] = useState(false);
  const [error, setError] = useState<string>();
  const problem = !device ? 'Choose a drive' : passphrase.length < 8 ? 'The passphrase needs at least 8 characters' : passphrase !== again ? 'The two passphrases are not the same' : label && !/^[A-Za-z0-9._-]{1,16}$/.test(label) ? 'The name uses letters, digits, . _ - (at most 16)' : null;

  if (!candidates.length)
    return (
      <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
        <span className="min-w-0 flex-1">{t('No free drive: every drive holds the running system, is mounted, or is in an array, pool or volume. Unmount a drive on the Storage page to encrypt it.')}</span>
        <Btn onClick={onCancel}>{t('Close')}</Btn>
      </div>
    );
  return (
    <form
      className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        encrypt
          .mutateAsync({ device, passphrase, fsType, ...(label && { label }), autoUnlock })
          .then((r) => onDone(r.device, r.mountPoint))
          .catch((err: Error) => err.message !== 'Cancelled' && setError(err.message || t('The drive could not be encrypted')));
      }}
    >
      <select data-autofocus aria-label={t('Drive to encrypt')} value={device} onChange={(e) => setDevice(e.target.value)} className={`${FIELD} w-full`}>
        {candidates.map((c) => (
          <option key={c.path} value={c.path}>
            {c.path} — {c.description}
          </option>
        ))}
      </select>
      <div className="mt-[0.5rem] flex items-center gap-[0.5rem]">
        <input aria-label={t('Passphrase')} type="password" autoComplete="new-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder={t('Passphrase (8 characters or more)')} className={`${FIELD} flex-1`} />
        <input aria-label={t('Passphrase again')} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder={t('The same passphrase again')} className={`${FIELD} flex-1`} />
      </div>
      <div className="mt-[0.5rem] flex items-center gap-[0.5rem]">
        <select aria-label={t('File system inside')} value={fsType} onChange={(e) => setFsType(e.target.value as typeof fsType)} className={`${FIELD} w-[11rem]`}>
          <option value="ext4">{t('ext4 inside (usual)')}</option>
          <option value="xfs">{t('XFS inside')}</option>
          <option value="btrfs">{t('Btrfs inside')}</option>
        </select>
        <input aria-label={t('Name')} value={label} onChange={(e) => setLabel(e.target.value.trim())} maxLength={16} placeholder={t('Name: vault')} className={`${FIELD} w-[10rem]`} />
        <span className="min-w-0 flex-1 truncate font-mono text-[0.74rem] text-ink-2">{t('→ /mnt/disks/')}{label || device.replace('/dev/', '').replace(/[^A-Za-z0-9._-]/g, '_')}</span>
      </div>
      <label className={`mt-[0.6rem] flex items-start gap-[0.45rem] text-[0.76rem] text-ink-2 ${autoUnlockSupported ? 'cursor-pointer' : 'opacity-50'}`}>
        <input type="checkbox" className="mt-[0.15rem]" checked={autoUnlock} disabled={!autoUnlockSupported} onChange={(e) => setAutoUnlock(e.target.checked)} />
        <span>
          {t('Unlock it at every start of the server, with a key file kept on the system drive.')}
          <span className="block text-[0.72rem] text-muted">{autoUnlock ? t('Protects the drive when it leaves the server (returned, sold, stolen alone) — not when the whole server is taken.') : t('Left off, the drive stays locked after a restart until the passphrase is typed here: nothing on this server can open it.')}</span>
        </span>
      </label>
      <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
        <p className={`min-w-0 flex-1 truncate text-[0.74rem] ${error ? 'text-red' : 'text-amber'}`} title={error}>
          {error ?? problem ?? t('Everything on {device} is erased. A lost passphrase cannot be recovered by anyone.', { device })}
        </p>
        <Btn onClick={onCancel}>{t('Cancel')}</Btn>
        <Btn type="submit" variant="danger" disabled={!!problem || encrypt.isPending}>
          {encrypt.isPending ? t('Encrypting… (about a minute)') : t('Erase and encrypt')}
        </Btn>
      </div>
    </form>
  );
}
