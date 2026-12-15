// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../../components/btn';
import { HostTaskDialog } from '../../../components/host-task-dialog';
import { invalidateNetwork } from '../../api/invalidate';
import { useTailscaleOverview } from '../../api/queries';
import { TailscalePanel } from '../tailscale/tailscale-panel';
import { WireguardConfigDialog } from '../wireguard/wireguard-config-dialog';
import { WireguardPanel } from '../wireguard/wireguard-panel';
import { t as tr } from '@/lib/i18n';

const TABS = [
  { key: 'tailscale', get label() { return tr('Tailscale'); } },
  { key: 'wireguard', get label() { return tr('WireGuard'); } },
] as const;
type Tab = (typeof TABS)[number]['key'];

/** VPN: Tailscale (a private network of your devices, run for you) and WireGuard (your own tunnels). */
export function VpnDialog({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const tailscale = useTailscaleOverview(true);
  const [picked, setPicked] = useState<Tab | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);
  const [shown, setShown] = useState<{ name: string; config: string } | null>(null);
  // Opens on what the server uses: Tailscale when it is there, else WireGuard.
  const tab =
    picked ?? (tailscale.data ? (tailscale.data.installed ? 'tailscale' : 'wireguard') : null);

  if (task)
    return (
      <HostTaskDialog
        title={task.title}
        taskId={task.id}
        onDone={() => invalidateNetwork(qc)}
        onClose={() => setTask(null)}
      />
    );
  if (shown)
    return (
      <WireguardConfigDialog
        name={shown.name}
        config={shown.config}
        onClose={() => setShown(null)}
      />
    );
  return (
    <Dialog
      title={tr('VPN')}
      subtitle={tr('Reach this server and its network privately from anywhere: through Tailscale, or through WireGuard tunnels of your own.')}
      width="58rem"
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end">
          <Btn onClick={onClose}>{tr('Close')}</Btn>
        </div>
      }
    >
      <div
        role="tablist"
        className="mb-[0.8rem] flex gap-[0.4rem] border-b border-line pb-[0.6rem]"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab}
            onClick={() => setPicked(t.key)}
            className={`h-[1.9rem] rounded-[0.35rem] border px-[0.8rem] text-[0.76rem] font-medium transition-colors ${t.key === tab ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white/5 text-ink-2 hover:text-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-[20rem]">
        {tab === 'tailscale' && <TailscalePanel canManage={canManage} onTask={setTask} />}
        {tab === 'wireguard' && (
          <WireguardPanel canManage={canManage} onTask={setTask} onConfig={setShown} />
        )}
        {!tab && <p className="text-[0.8rem] text-ink-2">{tr("Looking at the server's VPNs…")}</p>}
      </div>
    </Dialog>
  );
}
