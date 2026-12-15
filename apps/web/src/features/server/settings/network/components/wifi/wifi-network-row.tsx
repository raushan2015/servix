// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Lock } from 'lucide-react';
import { useState } from 'react';
import type { WifiNetwork } from '@servix/types';
import { Btn } from '../../../components/btn';
import { Badge } from '../../../components/status-dot';
import { useFeedback } from '../../../use-feedback';
import { useConnectWifi } from '../../api/actions/use-connect-wifi';
import { useDisconnectWifi } from '../../api/actions/use-disconnect-wifi';
import { WifiSignal } from './wifi-signal';
import { t } from '@/lib/i18n';

/** One network the adapter hears: join it (asking for the password when it needs one) or leave it. */
export function WifiNetworkRow({ adapter, network: n, canManage }: { adapter: string; network: WifiNetwork; canManage: boolean }) {
  const fb = useFeedback();
  const connect = useConnectWifi();
  const disconnect = useDisconnectWifi();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const report = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') fb.setError(e.message || fallback);
  };
  const join = (pw?: string) =>
    connect
      .mutateAsync({ name: adapter, ssid: n.ssid, ...(pw && { password: pw }) })
      .then(() => {
        fb.setNotice(t('{adapter} joined {ssid}. It is joined again by itself after a restart.', { adapter, ssid: n.ssid }));
        setAsking(false);
        setPassword('');
      })
      .catch(report(t('The network could not be joined')));
  const hidden = !n.ssid;

  return (
    <div className="border-b border-white/5 px-[0.7rem] py-[0.45rem] last:border-0">
      <div className="flex items-center gap-[0.7rem] text-[0.78rem]">
        <WifiSignal signal={n.signal} />
        <span className={`min-w-0 flex-1 truncate ${hidden ? 'text-ink-2 italic' : 'font-medium text-white'}`} title={n.bssid}>
          {hidden ? t('Hidden network') : n.ssid}
        </span>
        {n.inUse && <Badge tone="green">{t('Connected')}</Badge>}
        {!n.inUse && n.savedUuid && <Badge tone="gray">{t('Saved')}</Badge>}
        <span className="inline-flex w-[9.5rem] items-center gap-[0.3rem] text-[0.72rem] text-ink-2">
          {n.auth !== 'open' && <Lock className="h-[0.7rem] w-[0.7rem] shrink-0" />}
          <span className="truncate">{n.security}</span>
        </span>
        <span className="w-[6.5rem] text-[0.72rem] text-ink-2">
          {t('{band} · ch {channel}', { band: n.band, channel: n.channel })}
        </span>
        <span className="flex w-[5.5rem] justify-end">
          {n.inUse ? (
            <Btn size="xs" disabled={!canManage || disconnect.isPending} onClick={() => disconnect.mutateAsync({ name: adapter }).then(() => fb.setNotice(t('{adapter} left {ssid}', { adapter, ssid: n.ssid }))).catch(report(t('The network could not be left')))}>
              {disconnect.isPending ? t('Leaving…') : t('Leave')}
            </Btn>
          ) : hidden ? null : (
            <Btn
              size="xs"
              variant="primary"
              disabled={!canManage || connect.isPending || n.auth === 'enterprise'}
              title={n.auth === 'enterprise' ? t('Asks for a user name and password (802.1X), which cannot be set up from this page yet') : undefined}
              onClick={() => (n.auth === 'password' && !n.savedUuid ? setAsking(!asking) : void join())}
            >
              {connect.isPending ? t('Joining…') : t('Join')}
            </Btn>
          )}
        </span>
      </div>
      {asking && (
        <form
          className="mt-[0.45rem] flex items-center gap-[0.5rem] pl-[1.8rem]"
          onSubmit={(e) => {
            e.preventDefault();
            void join(password);
          }}
        >
          <input
            data-autofocus
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field opens because the user asked to join this network
            autoFocus
            type="password"
            autoComplete="off"
            aria-label={t('Password for {ssid}', { ssid: n.ssid })}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('Wi-Fi password (8 to 63 characters)')}
            className="h-[1.85rem] min-w-0 flex-1 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.76rem] text-white placeholder:text-subtle"
          />
          <Btn type="submit" variant="primary" disabled={password.length < 8 || password.length > 64 || connect.isPending}>
            {connect.isPending ? t('Joining… (up to 30 s)') : t('Join')}
          </Btn>
          <Btn onClick={() => setAsking(false)}>{t('Cancel')}</Btn>
        </form>
      )}
    </div>
  );
}
