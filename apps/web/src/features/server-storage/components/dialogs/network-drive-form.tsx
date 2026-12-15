// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { NetworkDriveType } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useAddNetworkDrive } from '../../api/actions/use-add-network-drive';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';
const HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$|^\[?[0-9A-Fa-f:]{2,39}\]?$/;
const MOUNT = /^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;

/** Where the share is, how to sign in, and where it appears on this server. */
export function NetworkDriveForm({ tools, installing, onInstall, onAdded, onCancel }: { tools: Record<NetworkDriveType, boolean>; installing: boolean; onInstall: (type: NetworkDriveType) => void; onAdded: (mountPoint: string) => void; onCancel: () => void }) {
  const add = useAddNetworkDrive();
  const [type, setType] = useState<NetworkDriveType>('smb');
  const [server, setServer] = useState('');
  const [share, setShare] = useState('');
  const [mountPoint, setMountPoint] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState<string>();
  const name = share.split('/').filter(Boolean).pop() ?? '';
  const suggested = server && name ? `/mnt/remotes/${`${server}_${name}`.replace(/[^A-Za-z0-9._-]/g, '_')}` : '';
  const shareOk = type === 'nfs' ? /^\/[A-Za-z0-9._@+/ -]*$/.test(share) && share.length > 1 : /^[A-Za-z0-9._$ -]+(\/[A-Za-z0-9._ -]+)*$/.test(share);
  const ok = HOST.test(server) && shareOk && (!mountPoint || MOUNT.test(mountPoint));

  return (
    <form
      className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        add
          .mutateAsync({ type, server, share, ...(mountPoint && { mountPoint }), ...(type === 'smb' && username && { username, password }), readOnly })
          .then((r) => onAdded(r.mountPoint))
          .catch((err: Error) => err.message !== 'Cancelled' && setError(err.message || t('The share could not be mounted')));
      }}
    >
      <div className="flex items-center gap-[0.5rem]">
        <select aria-label={t('Kind of share')} value={type} onChange={(e) => setType(e.target.value as NetworkDriveType)} className={`${FIELD} w-[15rem] max-lg:max-w-full`}>
          <option value="smb">{t('SMB — Windows, most NAS boxes')}</option>
          <option value="nfs">{t('NFS — Linux, Unix, NAS boxes')}</option>
        </select>
        <input data-autofocus aria-label={t('Server')} value={server} onChange={(e) => setServer(e.target.value.trim())} placeholder={t('Server: nas.lan or 192.168.1.20')} className={`${FIELD} flex-1`} />
        <input aria-label={t('Share')} value={share} onChange={(e) => setShare(e.target.value)} placeholder={type === 'nfs' ? t('Exported folder: /volume1/media') : t('Share name: media')} className={`${FIELD} flex-1`} />
      </div>
      {!tools[type] ? (
        <div className="mt-[0.6rem] flex items-center gap-[0.6rem] text-[0.78rem] text-ink-2">
          <span className="min-w-0 flex-1">{t('The')} {type === 'nfs' ? 'NFS' : 'SMB'} {t('client is not installed on this server.')}</span>
          <Btn variant="primary" disabled={installing} onClick={() => onInstall(type)}>
            {t('Install')} {type === 'nfs' ? 'NFS' : 'SMB'} {t('client')}
          </Btn>
          <Btn onClick={onCancel}>{t('Cancel')}</Btn>
        </div>
      ) : (
        <>
          <div className="mt-[0.5rem] flex items-center gap-[0.5rem]">
            {type === 'smb' && (
              <>
                <input aria-label={t('User name')} autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t('User name (empty = guest)')} className={`${FIELD} w-[13rem] max-lg:max-w-full`} />
                <input aria-label={t('Password')} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password')} disabled={!username} className={`${FIELD} w-[11rem]`} />
              </>
            )}
            <input aria-label={t('Mount point')} value={mountPoint} onChange={(e) => setMountPoint(e.target.value.trim())} placeholder={suggested ? t('Appears at {suggested}', { suggested }) : t('Appears under /mnt/remotes')} className={`${FIELD} flex-1 font-mono`} />
          </div>
          <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
            <label className="inline-flex cursor-pointer items-center gap-[0.4rem] text-[0.76rem] text-ink-2">
              <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} /> {t('Read-only')}
            </label>
            <p className="min-w-0 flex-1 truncate text-[0.74rem] text-red">{error}</p>
            <Btn onClick={onCancel}>{t('Cancel')}</Btn>
            <Btn type="submit" variant="primary" disabled={!ok || add.isPending}>
              {add.isPending ? t('Mounting… (up to 30 s)') : t('Mount')}
            </Btn>
          </div>
        </>
      )}
    </form>
  );
}
