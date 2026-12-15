// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { WireguardTunnel } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { Badge, StatusDot } from '../../../components/status-dot';
import { useDeleteWireguardTunnel } from '../../api/actions/use-delete-wireguard-tunnel';
import { useRemoveWireguardPeer } from '../../api/actions/use-remove-wireguard-peer';
import { useSetWireguardEnabled } from '../../api/actions/use-set-wireguard-enabled';
import { useSetWireguardState } from '../../api/actions/use-set-wireguard-state';
import { useWireguardPeerConfig } from '../../api/actions/use-wireguard-peer-config';
import { WireguardPeerForm } from './wireguard-peer-form';
import { t as tr } from '@/lib/i18n';

const size = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : b >= 1024 ** 2 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

/** "2 minutes ago" for the last key exchange; a device counts as connected for three minutes after it. */
function seen(iso: string | null, now: number): { live: boolean; text: string } {
  if (!iso) return { live: false, text: tr('Never connected') };
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  const text = s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86_400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86_400)} d ago`;
  return { live: s < 180, text };
}

/** One tunnel: its state, start/stop, and its devices. */
export function WireguardTunnelCard({ tunnel: t, canManage, now, report, onConfig }: { tunnel: WireguardTunnel; canManage: boolean; /** The time the list was read at. */ now: number; report: (p: Promise<unknown>, done: string, fallback: string) => void; onConfig: (name: string, config: string) => void }) {
  const state = useSetWireguardState();
  const enabled = useSetWireguardEnabled();
  const del = useDeleteWireguardTunnel();
  const removePeer = useRemoveWireguardPeer();
  const peerConfig = useWireguardPeerConfig();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'start' | null>(null);
  const start = () => report(state.mutateAsync({ name: t.name, up: true }), tr('{name} is running.', { name: t.name }), tr('The tunnel could not be started'));

  return (
    <div className="rounded-[0.4rem] border border-line">
      {confirm === 'delete' && (
        <ConfirmDialog
          title={tr('Delete {name}?', { name: t.name })}
          body={tr('The tunnel is stopped and removed with its keys{v1}.', { v1: t.peers.length ? ` and its ${t.peers.length} device${t.peers.length === 1 ? '' : 's'}: their configurations stop working` : '' })}
          confirm={tr('Delete tunnel')}
          onConfirm={() => del.mutateAsync({ name: t.name }).then(() => report(Promise.resolve(), tr('{name} was deleted.', { name: t.name }), ''))}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'start' && (
        <ConfirmDialog
          title={tr('Send all traffic through {name}?', { name: t.name })}
          body={tr("This tunnel takes all of the server's traffic. Once it runs, the server may no longer be reachable from outside at its usual address — this page included. It stays reachable from its own network.")}
          confirm={tr('Start tunnel')}
          onConfirm={() => state.mutateAsync({ name: t.name, up: true }).then(() => report(Promise.resolve(), tr('{name} is running.', { name: t.name }), ''))}
          onClose={() => setConfirm(null)}
        />
      )}
      <div className="flex items-center gap-[0.7rem] px-[0.7rem] py-[0.55rem]">
        <span className="font-mono font-semibold text-white">{t.name}</span>
        <StatusDot tone={t.up ? 'green' : 'gray'} className="text-[0.76rem]">
          {t.up ? tr('Running') : tr('Stopped')}
        </StatusDot>
        <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2" title={t.publicKey ? tr('Public key {publicKey}', { publicKey: t.publicKey }) : undefined}>
          {[t.addresses.join(', '), t.role === 'server' && t.listenPort ? `UDP port ${t.listenPort}` : null, t.role === 'client' ? `connects to ${t.peers[0]?.endpoint ?? 'another server'}` : null].filter(Boolean).join(' · ')}
        </span>
        {t.nat && <Badge tone="blue">{tr('Passes traffic on')}</Badge>}
        {t.routesAll && <Badge tone="amber">{tr('Takes all traffic')}</Badge>}
        {t.enabled !== null && (
          <span className="inline-flex items-center gap-[0.4rem] text-[0.72rem] text-ink-2">
            {tr('At start-up')}
            <Toggle label={tr('Start {name} with the server', { name: t.name })} checked={t.enabled} disabled={!canManage || enabled.isPending} onChange={(on) => report(enabled.mutateAsync({ name: t.name, enabled: on }), on ? tr('{name} starts with the server.', { name: t.name }) : tr('{name} no longer starts with the server.', { name: t.name }), tr('The setting could not be changed'))} />
          </span>
        )}
        {t.up ? (
          <Btn size="xs" disabled={!canManage || state.isPending} onClick={() => report(state.mutateAsync({ name: t.name, up: false }), tr('{name} was stopped.', { name: t.name }), tr('The tunnel could not be stopped'))}>
            {tr('Stop')}
          </Btn>
        ) : (
          <Btn size="xs" variant="primary" disabled={!canManage || state.isPending} onClick={() => (t.routesAll ? setConfirm('start') : start())}>
            {state.isPending ? tr('Starting…') : tr('Start')}
          </Btn>
        )}
        <Btn size="xs" variant="danger" disabled={!canManage || !t.ours || del.isPending} title={t.ours ? undefined : tr('Not set up from this page: remove /etc/wireguard/{name}.conf by hand', { name: t.name })} onClick={() => setConfirm('delete')}>
          {tr('Delete')}
        </Btn>
      </div>
      {t.peers.map((p) => {
        const s = seen(t.up ? p.latestHandshake : null, now);
        const label = p.name ?? `${p.publicKey.slice(0, 10)}…`;
        return (
          <div key={p.publicKey} className="flex items-center gap-[0.7rem] border-t border-white/5 px-[0.7rem] py-[0.4rem] text-[0.76rem]">
            <StatusDot tone={s.live ? 'green' : 'gray'} />
            <span className="w-[11rem] truncate text-white" title={tr('{label} — public key {publicKey}', { label, publicKey: p.publicKey })}>
              {label}
            </span>
            <span className="w-[9.5rem] truncate font-mono text-ink-2" title={p.allowedIps.join(', ')}>
              {p.allowedIps.join(', ')}
            </span>
            <span className="min-w-0 flex-1 truncate text-ink-2" title={p.endpoint ?? undefined}>
              {!t.up ? tr('Tunnel stopped') : s.live ? tr('Connected{v1} · ↓ {v2} ↑ {v3}', { v1: p.endpoint ? ` from ${p.endpoint}` : '', v2: size(p.txBytes), v3: size(p.rxBytes) }) : p.latestHandshake ? tr('Last seen {text}', { text: s.text }) : s.text}
            </span>
            <span className="inline-flex gap-[0.4rem]">
              {p.hasConfig && (
                <Btn size="xs" disabled={!canManage || peerConfig.isPending} onClick={() => peerConfig.mutateAsync({ tunnel: t.name, publicKey: p.publicKey }).then((r) => onConfig(r.name, r.config)).catch((e: Error) => e.message !== 'Cancelled' && report(Promise.reject(e), '', tr('The configuration could not be read')))}>
                  {tr('Show QR / file')}
                </Btn>
              )}
              {t.ours && t.role === 'server' && (
                <Btn size="xs" variant="danger" disabled={!canManage || removePeer.isPending} title={tr('It is cut off at once and its configuration stops working')} onClick={() => report(removePeer.mutateAsync({ tunnel: t.name, publicKey: p.publicKey, ...(p.name && { name: p.name }) }), tr('{label} was removed from {name}.', { label, name: t.name }), tr('The device could not be removed'))}>
                  {tr('Remove')}
                </Btn>
              )}
            </span>
          </div>
        );
      })}
      {t.role === 'server' && t.ours && !adding && (
        <div className="flex items-center gap-[0.6rem] border-t border-white/5 px-[0.7rem] py-[0.45rem]">
          <span className="min-w-0 flex-1 text-[0.74rem] text-ink-2">{t.peers.length ? tr('{length} device{v2}', { length: t.peers.length, v2: t.peers.length === 1 ? '' : 's' }) : tr('No device yet: add the phones, laptops or sites that may connect.')}</span>
          <Btn size="xs" variant="primary" disabled={!canManage} onClick={() => setAdding(true)}>
            {tr('Add device')}
          </Btn>
        </div>
      )}
      {adding && (
        <WireguardPeerForm
          tunnel={t}
          onAdded={(name, config) => {
            setAdding(false);
            onConfig(name, config);
          }}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}
