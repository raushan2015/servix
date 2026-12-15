// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Bluetooth } from 'lucide-react';
import type { BluetoothDevice } from '@servix/types';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { Badge } from '../../../components/status-dot';
import { useFeedback } from '../../../use-feedback';
import { useConnectBluetoothDevice } from '../../api/actions/use-connect-bluetooth-device';
import { useDisconnectBluetoothDevice } from '../../api/actions/use-disconnect-bluetooth-device';
import { usePairBluetoothDevice } from '../../api/actions/use-pair-bluetooth-device';
import { useRemoveBluetoothDevice } from '../../api/actions/use-remove-bluetooth-device';
import { useTrustBluetoothDevice } from '../../api/actions/use-trust-bluetooth-device';
import { t } from '@/lib/i18n';

const KIND: Record<string, string> = { 'audio-headset': 'Headset', 'audio-headphones': 'Headphones', 'audio-card': 'Speaker', 'input-keyboard': 'Keyboard', 'input-mouse': 'Mouse', 'input-gaming': 'Game controller', 'input-tablet': 'Tablet', phone: 'Phone', computer: 'Computer', printer: 'Printer', 'camera-photo': 'Camera', 'video-display': 'Display' };
/** A device that sent no name is listed under its address with dashes. */
const unnamed = (d: BluetoothDevice) => d.name.replace(/-/g, ':') === d.address;

/** One Bluetooth device: pair, connect, trust or forget it. */
export function BluetoothDeviceRow({ device: d, canManage }: { device: BluetoothDevice; canManage: boolean }) {
  const fb = useFeedback();
  const pair = usePairBluetoothDevice();
  const connect = useConnectBluetoothDevice();
  const disconnect = useDisconnectBluetoothDevice();
  const trust = useTrustBluetoothDevice();
  const remove = useRemoveBluetoothDevice();
  const id = { address: d.address, label: d.name };
  const report = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') fb.setError(e.message || fallback);
  };
  const busy = pair.isPending || connect.isPending || disconnect.isPending || remove.isPending;

  return (
    <div className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.45rem] text-[0.78rem] last:border-0">
      <Bluetooth className={`h-[0.95rem] w-[0.95rem] shrink-0 ${d.connected ? 'text-brand' : 'text-ink-2'}`} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${unnamed(d) ? 'text-ink-2' : 'font-medium text-white'}`}>{unnamed(d) ? t('Unnamed device') : d.name}</span>
        <span className="block truncate font-mono text-[0.68rem] text-ink-2">
          {d.address}
          {d.icon ? ` · ${KIND[d.icon] ?? d.icon}` : ''}
          {d.rssi !== null ? t(' · {rssi} dBm', { rssi: d.rssi }) : ''}
          {d.battery !== null ? t(' · battery {battery}%', { battery: d.battery }) : ''}
        </span>
      </span>
      {d.connected ? <Badge tone="green">{t('Connected')}</Badge> : d.paired ? <Badge tone="gray">{t('Paired')}</Badge> : null}
      {d.paired && (
        <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2" title={t('A trusted device may connect to the server without being asked')}>
          {t('Trusted')}
          <Toggle label={t('Trust {name}', { name: d.name })} checked={d.trusted} disabled={!canManage || trust.isPending} onChange={(on) => void trust.mutateAsync({ ...id, on }).then(() => fb.setNotice(on ? t('{name} may connect by itself', { name: d.name }) : t('{name} is no longer trusted', { name: d.name }))).catch(report(t('The setting could not be changed')))} />
        </span>
      )}
      <span className="inline-flex w-[11rem] justify-end gap-[0.4rem]">
        {!d.paired ? (
          <Btn size="xs" variant="primary" disabled={!canManage || busy} onClick={() => pair.mutateAsync(id).then(() => fb.setNotice(t('{name} is paired', { name: d.name }))).catch(report(t('The device could not be paired')))}>
            {pair.isPending ? t('Pairing… (up to 40 s)') : t('Pair')}
          </Btn>
        ) : d.connected ? (
          <Btn size="xs" disabled={!canManage || busy} onClick={() => disconnect.mutateAsync(id).then(() => fb.setNotice(t('{name} was disconnected', { name: d.name }))).catch(report(t('The device could not be disconnected')))}>
            {disconnect.isPending ? t('Disconnecting…') : t('Disconnect')}
          </Btn>
        ) : (
          <Btn size="xs" variant="primary" disabled={!canManage || busy} onClick={() => connect.mutateAsync(id).then(() => fb.setNotice(t('{name} is connected', { name: d.name }))).catch(report(t('The device could not be connected')))}>
            {connect.isPending ? t('Connecting…') : t('Connect')}
          </Btn>
        )}
        {d.paired && (
          <Btn size="xs" variant="danger" disabled={!canManage || busy} onClick={() => remove.mutateAsync(id).then(() => fb.setNotice(t('{name} was forgotten', { name: d.name }))).catch(report(t('The device could not be forgotten')))}>
            {t('Forget')}
          </Btn>
        )}
      </span>
    </div>
  );
}
