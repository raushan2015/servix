// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { EncryptedDrive } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useChangeDrivePassphrase } from '../../api/actions/use-change-drive-passphrase';
import { useEraseEncryptedDrive } from '../../api/actions/use-erase-encrypted-drive';
import { useSetAutoUnlock } from '../../api/actions/use-set-auto-unlock';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';

/** The rarely used actions of one encrypted drive: its passphrase, unlocking at start-up, and erasing it. */
export function EncryptedDriveManage({ drive: d, autoUnlockSupported, report }: { drive: EncryptedDrive; autoUnlockSupported: boolean; report: (p: Promise<unknown>, done: string, fallback: string) => Promise<boolean> }) {
  const change = useChangeDrivePassphrase();
  const auto = useSetAutoUnlock();
  const erase = useEraseEncryptedDrive();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [key, setKey] = useState('');
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="flex flex-col gap-[0.6rem] border-t border-white/5 bg-ink/10 px-[0.7rem] py-[0.7rem]">
      {confirm && (
        <ConfirmDialog
          title={t('Erase {device}?', { device: d.device })}
          body={t('The drive is locked and its encryption keys are destroyed. Everything on it is gone for good — no passphrase brings it back. The drive is then free for another use.')}
          confirm={t('Erase drive')}
          onConfirm={() => erase.mutateAsync({ device: d.device }).then(() => void report(Promise.resolve(), t('{device} was erased and is a free drive again.', { device: d.device }), ''))}
          onClose={() => setConfirm(false)}
        />
      )}
      <form
        className="flex items-center gap-[0.5rem]"
        onSubmit={(e) => {
          e.preventDefault();
          void report(change.mutateAsync({ device: d.device, current, next }), t('The passphrase of {device} was changed.', { device: d.device }), t('The passphrase could not be changed')).then((ok) => {
            if (!ok) return;
            setCurrent('');
            setNext('');
          });
        }}
      >
        <span className="w-[8.5rem] shrink-0 text-[0.76rem] text-ink-2">{t('Change passphrase')}</span>
        <input aria-label={t('Current passphrase')} type="password" autoComplete="off" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder={t('Current passphrase')} className={`${FIELD} flex-1`} />
        <input aria-label={t('New passphrase')} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder={t('New passphrase (8 or more)')} className={`${FIELD} flex-1`} />
        <Btn type="submit" disabled={current.length < 8 || next.length < 8 || current === next || change.isPending}>
          {change.isPending ? t('Changing…') : t('Change')}
        </Btn>
      </form>
      <form
        className="flex items-center gap-[0.5rem]"
        onSubmit={(e) => {
          e.preventDefault();
          void report(auto.mutateAsync({ device: d.device, on: !d.autoUnlock, ...(!d.autoUnlock && { passphrase: key }) }), d.autoUnlock ? t('{device} stays locked after a restart until its passphrase is typed. Its key file was destroyed.', { device: d.device }) : t('{device} is unlocked by the server at every start.', { device: d.device }), t('The setting could not be changed')).then((ok) => ok && setKey(''));
        }}
      >
        <span className="w-[8.5rem] shrink-0 text-[0.76rem] text-ink-2">{t('At start-up')}</span>
        {d.autoUnlock ? (
          <span className="min-w-0 flex-1 text-[0.74rem] text-ink-2">{t('Unlocked by the server itself, with a key file on the system drive.')}</span>
        ) : (
          <input aria-label={t('Passphrase to add a key file')} type="password" autoComplete="off" value={key} disabled={!autoUnlockSupported} onChange={(e) => setKey(e.target.value)} placeholder={autoUnlockSupported ? t('Stays locked. Type the passphrase to let the server unlock it') : t('This server cannot unlock drives by itself at start-up')} className={`${FIELD} flex-1`} />
        )}
        <Btn type="submit" disabled={auto.isPending || (!d.autoUnlock && (!autoUnlockSupported || key.length < 8))}>
          {d.autoUnlock ? t('Keep it locked') : t('Unlock at start-up')}
        </Btn>
      </form>
      <div className="flex items-center gap-[0.5rem]">
        <span className="w-[8.5rem] shrink-0 text-[0.76rem] text-ink-2">{t('Erase')}</span>
        <span className="min-w-0 flex-1 text-[0.74rem] text-ink-2">
          {d.version ?? 'LUKS'} · {d.keySlots} {t('key')}{d.keySlots === 1 ? '' : 's'} {t('· id')} {d.uuid.slice(0, 8)}{t('. Erasing destroys the keys and everything on the drive.')}
        </span>
        <Btn variant="danger" disabled={erase.isPending} onClick={() => setConfirm(true)}>
          {t('Erase drive…')}
        </Btn>
      </div>
    </div>
  );
}
