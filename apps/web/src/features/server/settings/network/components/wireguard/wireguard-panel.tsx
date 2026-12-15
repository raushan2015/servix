// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Btn } from '../../../components/btn';
import { useInstallWireguard } from '../../api/actions/use-install-wireguard';
import { useWireguardOverview } from '../../api/queries';
import { WireguardCreateForm } from './wireguard-create-form';
import { WireguardTunnelCard } from './wireguard-tunnel-card';
import { t as tr } from '@/lib/i18n';

/** WireGuard: private tunnels into this server for phones and laptops, and tunnels out to another server. */
export function WireguardPanel({
  canManage,
  onTask,
  onConfig,
}: {
  canManage: boolean;
  onTask: (t: HostTask) => void;
  onConfig: (shown: { name: string; config: string }) => void;
}) {
  const wg = useWireguardOverview(true);
  const install = useInstallWireguard();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = wg.data;
  const report = (p: Promise<unknown>, done: string, fallback: string) => {
    setError(undefined);
    setNotice(undefined);
    p.then(() => setNotice(done || undefined)).catch(
      (e: Error) => e.message !== 'Cancelled' && setError(e.message || fallback),
    );
  };

  return (
    <div className="flex flex-col gap-[0.7rem] text-[0.8rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">
          {tr('Your own tunnels, with nobody in between: devices connect straight to this server (its UDP port has to be reachable from outside), or this server connects out to another one. Devices need the free WireGuard app.')}
        </p>
        {d?.installed && !creating && (
          <Btn variant="primary" disabled={!canManage} onClick={() => setCreating(true)}>
            {tr('New tunnel')}
          </Btn>
        )}
      </div>
      {wg.isLoading && <p className="text-ink-2">{tr("Reading the server's tunnels…")}</p>}
      {wg.error && <p className="text-red">{(wg.error as Error).message}</p>}
      {d && !d.installed && (
        <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
          <span className="min-w-0 flex-1">{tr('WireGuard is not installed on this server.')}</span>
          <Btn
            variant="primary"
            disabled={!canManage || install.isPending}
            onClick={() => {
              setError(undefined);
              install
                .mutateAsync({})
                .then(onTask)
                .catch(
                  (e: Error) =>
                    e.message !== 'Cancelled' &&
                    setError(e.message || tr('The installation could not start')),
                );
            }}
          >
            {tr('Install WireGuard')}
          </Btn>
        </div>
      )}
      {d?.installed && creating && (
        <WireguardCreateForm
          suggestion={d.suggestion}
          taken={d.tunnels.map((t) => t.name)}
          onDone={(message) => {
            setNotice(message);
            setError(undefined);
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      )}
      {d?.installed && d.tunnels.length === 0 && !creating && (
        <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
          {tr('No tunnel yet. Create one, add a device, and scan its code with the WireGuard app.')}
        </p>
      )}
      {d?.tunnels.map((t) => (
        <WireguardTunnelCard
          key={t.name}
          tunnel={t}
          canManage={canManage}
          now={wg.dataUpdatedAt}
          report={report}
          onConfig={(name, config) => onConfig({ name, config })}
        />
      ))}
      {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
      {error && <p className="text-[0.76rem] text-red">{error}</p>}
    </div>
  );
}
