// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { HostTaskDialog } from '../../../components/host-task-dialog';
import { useFeedback } from '../../../use-feedback';
import { useInstallBluetooth } from '../../api/actions/use-install-bluetooth';
import { useRenameBluetooth } from '../../api/actions/use-rename-bluetooth';
import { useSearchBluetooth } from '../../api/actions/use-search-bluetooth';
import { useSetBluetoothDiscoverable } from '../../api/actions/use-set-bluetooth-discoverable';
import { useSetBluetoothPower } from '../../api/actions/use-set-bluetooth-power';
import { useBluetoothOverview } from '../../api/queries';
import { BluetoothDeviceRow } from '../bluetooth/bluetooth-device-row';
import { t } from '@/lib/i18n';

/** Bluetooth: the adapter, the devices it knows and the ones nearby. */
export function BluetoothDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const fb = useFeedback();
  const bt = useBluetoothOverview(true);
  const power = useSetBluetoothPower();
  const visible = useSetBluetoothDiscoverable();
  const search = useSearchBluetooth();
  const rename = useRenameBluetooth();
  const install = useInstallBluetooth();
  const [name, setName] = useState<string | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const d = bt.data;
  const a = d?.adapter;
  const report = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') fb.setError(e.message || fallback);
  };

  if (task) return <HostTaskDialog title={task.title} taskId={task.id} onDone={() => void bt.refetch()} onClose={() => setTask(null)} />;
  return (
    <Dialog
      title={t('Bluetooth')}
      subtitle={t('Pair keyboards, speakers, phones and other devices with the server.')}
      width="48rem"
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end">
          <Btn onClick={onClose}>{t('Close')}</Btn>
        </div>
      }
    >
      <div className="flex min-h-[18rem] flex-col gap-[0.7rem]">
        {bt.isLoading && <p className="text-[0.8rem] text-ink-2">{t('Looking for the Bluetooth adapter…')}</p>}
        {bt.error && <p className="text-[0.8rem] text-red">{(bt.error as Error).message}</p>}
        {d && !d.available && (
          <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">
            <span className="min-w-0 flex-1">{d.reason}</span>
            {/not installed/.test(d.reason ?? '') && (
              <Btn variant="primary" disabled={!canManage || install.isPending} onClick={() => install.mutateAsync({}).then(setTask).catch(report(t('The installation could not start')))}>
                {t('Install Bluetooth')}
              </Btn>
            )}
          </div>
        )}
        {a && (
          <>
            <div className="flex items-center gap-[0.8rem] text-[0.78rem]">
              {name === null ? (
                <>
                  <span className="font-semibold text-white">{a.name}</span>
                  <span className="font-mono text-[0.7rem] text-ink-2">{a.address}</span>
                  <Btn size="xs" disabled={!canManage} onClick={() => setName(a.name)}>
                    {t('Rename')}
                  </Btn>
                </>
              ) : (
                <form
                  className="flex items-center gap-[0.4rem]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    rename
                      .mutateAsync({ name: name.trim() })
                      .then(() => {
                        fb.setNotice(t('Other devices now see the server as {v1}', { v1: name.trim() }));
                        setName(null);
                      })
                      .catch(report(t('The name could not be changed')));
                  }}
                >
                  <input data-autofocus aria-label={t('Bluetooth name')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="h-[1.7rem] w-[13rem] max-lg:max-w-full rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] text-[0.76rem] text-white" />
                  <Btn size="xs" type="submit" variant="primary" disabled={!name.trim() || rename.isPending}>
                    {t('Save')}
                  </Btn>
                  <Btn size="xs" onClick={() => setName(null)}>
                    {t('Cancel')}
                  </Btn>
                </form>
              )}
              <span className="flex-1" />
              <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2" title={t('Other devices can find the server and pair with it, for three minutes')}>
                {t('Visible to others')}
                <Toggle label={t('Visible to other devices')} checked={a.discoverable} disabled={!canManage || !a.powered || visible.isPending} onChange={(on) => void visible.mutateAsync({ on }).then(() => fb.setNotice(on ? t('Other devices can find the server for three minutes') : t('The server is hidden from other devices'))).catch(report(t('The visibility could not be changed')))} />
              </span>
              <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2">
                {t('Bluetooth')}
                <Toggle label={t('Bluetooth')} checked={a.powered} disabled={!canManage || power.isPending} onChange={(on) => void power.mutateAsync({ on }).then(() => fb.setNotice(t('Bluetooth was switched {v1}', { v1: on ? 'on' : 'off' }))).catch(report(t('Bluetooth could not be switched')))} />
              </span>
              <Btn disabled={!canManage || !a.powered || a.discovering || search.isPending} onClick={() => search.mutateAsync({ seconds: 15 }).catch(report(t('The search could not start')))} icon={<Search className="h-[0.85rem] w-[0.85rem]" />}>
                {a.discovering ? t('Searching…') : t('Search')}
              </Btn>
            </div>
            <div className="max-h-[22rem] min-h-0 overflow-y-auto rounded-[0.35rem] border border-line">
              {!a.powered ? (
                <p className="p-[0.9rem] text-center text-[0.78rem] text-ink-2">{t('Bluetooth is switched off.')}</p>
              ) : d.devices.length === 0 ? (
                <p className="p-[0.9rem] text-center text-[0.78rem] text-ink-2">{a.discovering ? t('Searching for devices nearby…') : t('No device yet. Put the device in pairing mode, then press Search.')}</p>
              ) : (
                d.devices.map((dev) => <BluetoothDeviceRow key={dev.address} device={dev} canManage={canManage} />)
              )}
            </div>
            <p className="text-[0.72rem] text-ink-2">{t('Devices that are not paired leave this list about half a minute after a search. A device that shows a code to type cannot be paired from this page.')}</p>
          </>
        )}
      </div>
    </Dialog>
  );
}
