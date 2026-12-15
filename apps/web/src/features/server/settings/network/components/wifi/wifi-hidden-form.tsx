// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Btn } from '../../../components/btn';
import { useFeedback } from '../../../use-feedback';
import { useConnectWifi } from '../../api/actions/use-connect-wifi';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.85rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.76rem] text-white placeholder:text-subtle';

/** Join a network that does not announce its name. */
export function WifiHiddenForm({ adapter, onDone }: { adapter: string; onDone: () => void }) {
  const fb = useFeedback();
  const connect = useConnectWifi();
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const bad = !ssid || new TextEncoder().encode(ssid).length > 32 || (password.length > 0 && (password.length < 8 || password.length > 64));
  return (
    <form
      className="flex items-center gap-[0.5rem] rounded-[0.35rem] border border-line bg-ink/10 p-[0.6rem]"
      onSubmit={(e) => {
        e.preventDefault();
        connect
          .mutateAsync({ name: adapter, ssid, hidden: true, ...(password && { password }) })
          .then(() => {
            fb.setNotice(t('{adapter} joined {ssid}', { adapter, ssid }));
            onDone();
          })
          .catch((err: Error) => err.message !== 'Cancelled' && fb.setError(err.message || t('The network could not be joined')));
      }}
    >
      <input data-autofocus aria-label={t('Network name')} value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder={t('Network name (SSID)')} className={`${FIELD} flex-1`} />
      <input type="password" autoComplete="off" aria-label={t('Password')} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password (empty for an open network)')} className={`${FIELD} flex-1`} />
      <Btn type="submit" variant="primary" disabled={bad || connect.isPending}>
        {connect.isPending ? t('Joining…') : t('Join')}
      </Btn>
      <Btn onClick={onDone}>{t('Cancel')}</Btn>
    </form>
  );
}
