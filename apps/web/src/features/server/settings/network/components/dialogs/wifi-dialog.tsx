// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { StatusDot, type Tone } from '../../../components/status-dot';
import { useFeedback } from '../../../use-feedback';
import { useRescanWifi } from '../../api/actions/use-rescan-wifi';
import { useSetWifiRadio } from '../../api/actions/use-set-wifi-radio';
import { useWifiOverview } from '../../api/queries';
import { WifiHiddenForm } from '../wifi/wifi-hidden-form';
import { WifiNetworkRow } from '../wifi/wifi-network-row';
import { WifiSavedList } from '../wifi/wifi-saved-list';
import { t } from '@/lib/i18n';

const STATE: Record<string, { tone: Tone; label: string }> = {
  connected: { tone: 'green', get label() { return t('Connected'); } },
  connecting: { tone: 'blue', get label() { return t('Joining…'); } },
  disconnected: { tone: 'gray', get label() { return t('Not connected'); } },
  unavailable: { tone: 'gray', get label() { return t('Switched off'); } },
  unmanaged: { tone: 'amber', get label() { return t('Not handled here'); } },
};

/** Wi-Fi: the networks an adapter hears, joining and leaving them, and the saved ones. */
export function WifiDialog({ initial, canManage, primary, onClose }: { initial: string | null; canManage: boolean; /** The interface this page reaches the server through. */ primary: string | null; onClose: () => void }) {
  const fb = useFeedback();
  const [picked, setPicked] = useState(initial);
  const wifi = useWifiOverview(picked, true);
  const rescan = useRescanWifi();
  const radio = useSetWifiRadio();
  const [hidden, setHidden] = useState(false);
  const d = wifi.data;
  const adapter = d?.adapters.find((a) => a.name === picked) ?? d?.adapters.find((a) => a.state !== 'unmanaged') ?? d?.adapters[0];
  const st = adapter ? STATE[adapter.state]! : null;

  return (
    <Dialog
      title={t('Wi-Fi')}
      subtitle={t('Join the server to a wireless network. A joined network is saved and joined again after a restart.')}
      width="50rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[0.5rem]">
          <Btn disabled={!canManage || !adapter || !d?.backend || !d.radio} onClick={() => setHidden(true)}>
            {t('Join a hidden network')}
          </Btn>
          <Btn onClick={onClose}>{t('Close')}</Btn>
        </div>
      }
    >
      <div className="flex min-h-[20rem] flex-col gap-[0.7rem]">
        {wifi.isLoading && <p className="text-[0.8rem] text-ink-2">{t('Looking for Wi-Fi adapters…')}</p>}
        {wifi.error && <p className="text-[0.8rem] text-red">{(wifi.error as Error).message}</p>}
        {d && adapter && st && (
          <div className="flex items-center gap-[0.7rem] text-[0.78rem]">
            {d.adapters.length > 1 ? (
              <select aria-label={t('Wi-Fi adapter')} value={adapter.name} onChange={(e) => setPicked(e.target.value)} className="h-[1.85rem] rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] font-mono text-[0.74rem] text-white">
                {d.adapters.map((a) => (
                  <option key={a.name}>{a.name}</option>
                ))}
              </select>
            ) : (
              <span className="font-mono font-semibold text-white">{adapter.name}</span>
            )}
            <StatusDot tone={st.tone}>{adapter.ssid ? `${st.label} to ${adapter.ssid}` : st.label}</StatusDot>
            <span className="min-w-0 flex-1 truncate text-[0.72rem] text-ink-2" title={adapter.model ?? undefined}>
              {[adapter.ipv4, adapter.model].filter(Boolean).join(' · ')}
            </span>
            {d.backend && (
              <>
                <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2">
                  {t('Wi-Fi')}
                  <Toggle
                    label={t('Wi-Fi radio')}
                    checked={d.radio}
                    disabled={!canManage || radio.isPending}
                    onChange={(on) => void radio.mutateAsync({ on }).then(() => fb.setNotice(t('Wi-Fi was switched {v1}', { v1: on ? 'on' : 'off' }))).catch((e: Error) => e.message !== 'Cancelled' && fb.setError(e.message || t('Wi-Fi could not be switched')))}
                  />
                </span>
                <Btn disabled={!d.radio || rescan.isPending} onClick={() => rescan.mutateAsync({ name: adapter.name }).catch((e: Error) => fb.setError(e.message || t('The scan failed')))} icon={<RefreshCw className={`h-[0.85rem] w-[0.85rem] ${rescan.isPending ? 'animate-spin' : ''}`} />}>
                  {rescan.isPending ? t('Scanning…') : t('Scan')}
                </Btn>
              </>
            )}
          </div>
        )}
        {d?.reason && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">{d.reason}</p>}
        {adapter && primary === adapter.name && <p className="text-[0.73rem] text-amber">{t('This page reaches the server through {name}. Leaving its network, or joining another one, can cut the connection.', { name: adapter.name })}</p>}
        {hidden && adapter && <WifiHiddenForm adapter={adapter.name} onDone={() => setHidden(false)} />}

        {d?.backend && adapter && (
          <div className="max-h-[19rem] min-h-0 overflow-y-auto rounded-[0.35rem] border border-line">
            {!d.radio ? (
              <p className="p-[0.9rem] text-center text-[0.78rem] text-ink-2">{t('Wi-Fi is switched off.')}</p>
            ) : d.networks.length === 0 ? (
              <p className="p-[0.9rem] text-center text-[0.78rem] text-ink-2">{t('{name} hears no network. Scan again, or move the antenna.', { name: adapter.name })}</p>
            ) : (
              d.networks.map((n) => <WifiNetworkRow key={n.ssid || n.bssid} adapter={adapter.name} network={n} canManage={canManage} />)
            )}
          </div>
        )}
        {d && <WifiSavedList saved={d.saved} canManage={canManage} />}
      </div>
    </Dialog>
  );
}
