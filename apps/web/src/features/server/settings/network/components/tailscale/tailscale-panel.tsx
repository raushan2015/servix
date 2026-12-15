// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask, TailscaleOverview } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../../components/btn';
import { StatusDot, type Tone } from '../../../components/status-dot';
import { useConnectTailscale } from '../../api/actions/use-connect-tailscale';
import { useDisconnectTailscale } from '../../api/actions/use-disconnect-tailscale';
import { useInstallTailscale } from '../../api/actions/use-install-tailscale';
import { useSetTailscale } from '../../api/actions/use-set-tailscale';
import { useTailscaleOverview } from '../../api/queries';
import { TailscaleDevices } from './tailscale-devices';
import { t as tr } from '@/lib/i18n';

const FIELD =
  'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';
const STATE: Record<TailscaleOverview['state'], { tone: Tone; label: string }> = {
  running: { tone: 'green', get label() { return tr('Connected'); } },
  stopped: { tone: 'gray', get label() { return tr('Disconnected'); } },
  'needs-login': { tone: 'amber', get label() { return tr('Not signed in'); } },
  starting: { tone: 'blue', get label() { return tr('Starting…'); } },
  'no-service': { tone: 'gray', get label() { return tr('Service not running'); } },
};
const ROUTE = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$|^[0-9A-Fa-f:]+\/\d{1,3}$/;
/** Reaching this page through Tailscale: its own addresses (100.64.0.0/10) and names. */
const viaTailscale = () =>
  typeof window !== 'undefined' &&
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\.ts\.net$/.test(window.location.hostname);

type Confirm = { title: string; body: string; confirm: string; run: () => Promise<unknown> };

/** Tailscale: the server's place in the tailnet, what it shares with it, and the other devices. */
export function TailscalePanel({
  canManage,
  onTask,
}: {
  canManage: boolean;
  onTask: (t: HostTask) => void;
}) {
  const ts = useTailscaleOverview(true);
  const install = useInstallTailscale();
  const connect = useConnectTailscale();
  const disconnect = useDisconnectTailscale();
  const set = useSetTailscale();
  const [authKey, setAuthKey] = useState('');
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [routes, setRoutes] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const d = ts.data;
  const report = (p: Promise<unknown>, done: string, fallback: string) => {
    setError(undefined);
    setNotice(undefined);
    return p
      .then(() => setNotice(done || undefined))
      .catch((e: Error) => void (e.message !== 'Cancelled' && setError(e.message || fallback)));
  };
  const change = (patch: Parameters<typeof set.mutateAsync>[0], done: string) =>
    report(
      set.mutateAsync({ ...patch, summary: `Tailscale: ${done.replace(/\.$/, '')}` }),
      done,
      tr('The setting could not be changed'),
    );
  const cutOff = viaTailscale()
    ? ' You are reaching this page through Tailscale: it will stop answering, and you will need another way in (the local network) to turn it back.'
    : ' If you reach this server through Tailscale, it will stop answering there.';
  const st = d ? STATE[d.state] : null;
  const url = (d?.state === 'needs-login' && (d.authUrl ?? authUrl)) || null;
  const typed = routes === null ? null : routes.split(/[\s,]+/).filter(Boolean);
  const exit = d?.peers.find((p) => p.exitNode) ?? null;
  const on = d?.state === 'running';
  const busy = !canManage || set.isPending;

  const settings: {
    label: string;
    hint: string;
    checked: boolean;
    toggle: (v: boolean) => void;
  }[] = d
    ? [
        {
          label: tr('Use the networks other devices share'),
          hint: tr('Reach the subnets other devices of the tailnet advertise.'),
          checked: d.acceptRoutes,
          toggle: (v) =>
            void change(
              { acceptRoutes: v },
              v
                ? 'Shared networks of other devices are used.'
                : 'Shared networks of other devices are no longer used.',
            ),
        },
        {
          label: tr('Offer this server as an exit node'),
          hint: tr('Other devices may send their internet traffic through this server. It has to be allowed once in the admin console.'),
          checked: d.advertiseExitNode,
          toggle: (v) =>
            void change(
              { advertiseExitNode: v },
              v
                ? 'This server is offered as an exit node.'
                : 'This server is no longer offered as an exit node.',
            ),
        },
        {
          label: tr('Tailscale SSH'),
          hint: tr('Devices of the tailnet open a shell on this server without SSH keys, as the tailnet’s rules allow.'),
          checked: d.ssh,
          toggle: (v) =>
            void change({ ssh: v }, v ? 'Tailscale SSH is on.' : 'Tailscale SSH is off.'),
        },
        {
          label: tr('Block incoming connections'),
          hint: tr('Nothing in the tailnet reaches this server; it still reaches the others.'),
          checked: d.shieldsUp,
          toggle: (v) =>
            v
              ? setConfirm({
                  title: tr('Block incoming connections?'),
                  body: tr('No device of the tailnet will reach this server any more — this panel, SSH and its shares included.{cutOff}', { cutOff }),
                  confirm: tr('Block'),
                  run: () =>
                    set
                      .mutateAsync({
                        shieldsUp: true,
                        summary: 'Tailscale: incoming connections are blocked',
                      })
                      .then(() => setNotice(tr('Incoming connections are blocked.'))),
                })
              : void change({ shieldsUp: false }, 'Incoming connections are allowed again.'),
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-[0.7rem] text-[0.8rem]">
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirm={confirm.confirm}
          onConfirm={confirm.run}
          onClose={() => setConfirm(null)}
        />
      )}
      {ts.isLoading && <p className="text-ink-2">{tr('Asking Tailscale…')}</p>}
      {ts.error && <p className="text-red">{(ts.error as Error).message}</p>}
      {d && !d.installed && (
        <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
          <span className="min-w-0 flex-1">
            {tr('Tailscale is not installed on this server. It joins your devices into one private network without opening a port on the router.')}
          </span>
          <Btn
            variant="primary"
            disabled={!canManage || install.isPending}
            onClick={() =>
              void report(
                install.mutateAsync({}).then(onTask),
                '',
                tr('The installation could not start'),
              )
            }
          >
            {tr('Install Tailscale')}
          </Btn>
        </div>
      )}
      {d?.installed && st && (
        <>
          <div className="flex items-center gap-[0.7rem]">
            <StatusDot tone={st.tone} className="font-medium">
              {st.label}
            </StatusDot>
            <span
              className="min-w-0 flex-1 truncate text-[0.76rem] text-ink-2"
              title={d.self?.addresses.join(', ')}
            >
              {d.self ? (
                <>
                  <span className="font-mono text-white select-all">
                    {d.self.dnsName || d.self.name}
                  </span>{' '}
                  · <span className="font-mono select-all">{d.self.addresses[0]}</span>
                  {d.tailnet ? ` · ${d.tailnet}` : ''}
                </>
              ) : (
                tr('Tailscale {v1}', { v1: d.version ?? '' })
              )}
            </span>
            <a
              href="https://login.tailscale.com/admin/machines"
              target="_blank"
              rel="noreferrer"
              className="text-[0.74rem] text-brand-2 hover:underline"
            >
              {tr('Admin console ↗')}
            </a>
            {on ? (
              <Btn
                size="xs"
                disabled={!canManage || disconnect.isPending}
                onClick={() =>
                  setConfirm({
                    title: tr('Disconnect Tailscale?'),
                    body: tr('This server leaves the tailnet until it is connected again; its sign-in is kept.{cutOff}', { cutOff }),
                    confirm: tr('Disconnect'),
                    run: () =>
                      disconnect
                        .mutateAsync({})
                        .then(() => setNotice(tr('Tailscale is disconnected.'))),
                  })
                }
              >
                {tr('Disconnect')}
              </Btn>
            ) : (
              d.state !== 'needs-login' && (
                <Btn
                  size="xs"
                  variant="primary"
                  disabled={!canManage || connect.isPending}
                  onClick={() =>
                    void report(
                      connect.mutateAsync({}),
                      tr('Tailscale is connected.'),
                      tr('Tailscale could not connect'),
                    )
                  }
                >
                  {connect.isPending ? tr('Connecting…') : tr('Connect')}
                </Btn>
              )
            )}
          </div>
          {d.health.map((h) => (
            <p key={h} className="text-[0.76rem] text-amber">
              {h}
            </p>
          ))}
          {d.state === 'needs-login' && (
            <form
              className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
              onSubmit={(e) => {
                e.preventDefault();
                void report(
                  connect.mutateAsync(authKey ? { authKey } : {}).then((r) => {
                    setAuthUrl(r.authUrl);
                    setAuthKey('');
                  }),
                  authKey ? tr('This server joined the tailnet.') : '',
                  tr('The sign-in could not be started'),
                );
              }}
            >
              <p className="text-ink-2">
                {tr('This server is not part of a tailnet yet. Sign in with your Tailscale account in the browser, or paste an auth key from the admin console (Settings › Keys).')}
              </p>
              <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
                <input
                  aria-label={tr('Auth key')}
                  type="password"
                  autoComplete="off"
                  value={authKey}
                  onChange={(e) => setAuthKey(e.target.value.trim())}
                  placeholder={tr('Auth key (optional): tskey-auth-…')}
                  className={`${FIELD} flex-1 font-mono`}
                />
                <Btn type="submit" variant="primary" disabled={!canManage || connect.isPending}>
                  {connect.isPending ? tr('Working…') : authKey ? tr('Join with the key') : tr('Sign in')}
                </Btn>
              </div>
              {url && (
                <p className="mt-[0.6rem]">
                  {tr('Open')}{' '}
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-brand-2 underline"
                  >
                    {url}
                  </a>{' '}
                  {tr('and sign in; this window follows along.')}
                </p>
              )}
            </form>
          )}
          {d.state !== 'needs-login' && d.state !== 'no-service' && (
            <>
              <div className="grid grid-cols-2 gap-x-[1.2rem] gap-y-[0.55rem] rounded-[0.4rem] border border-line p-[0.7rem]">
                {settings.map((s) => (
                  <div key={s.label} className="flex items-start gap-[0.6rem]">
                    <Toggle
                      label={s.label}
                      checked={s.checked}
                      disabled={busy}
                      onChange={s.toggle}
                    />
                    <span className="min-w-0">
                      <span className="block text-white">{s.label}</span>
                      <span className="block text-[0.72rem] text-ink-2">{s.hint}</span>
                    </span>
                  </div>
                ))}
              </div>
              <form
                className="flex items-center gap-[0.5rem]"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (typed)
                    void change(
                      { advertisedRoutes: typed },
                      typed.length
                        ? `${typed.join(', ')} ${typed.length === 1 ? 'is' : 'are'} shared with the tailnet. Allow ${typed.length === 1 ? 'it' : 'them'} once in the admin console.`
                        : 'No network of this server is shared any more.',
                    ).then(() => setRoutes(null));
                }}
              >
                <span className="w-[9.5rem] shrink-0 text-ink-2">{tr('Share networks')}</span>
                <input
                  aria-label={tr('Networks of this server shared with the tailnet')}
                  value={routes ?? d.advertisedRoutes.join(', ')}
                  onChange={(e) => setRoutes(e.target.value)}
                  placeholder={tr('None. Example: 192.168.1.0/24 — the tailnet reaches that network through this server')}
                  className={`${FIELD} flex-1 font-mono`}
                />
                <Btn
                  type="submit"
                  disabled={
                    busy ||
                    !typed ||
                    typed.some((r) => !ROUTE.test(r)) ||
                    typed.join() === d.advertisedRoutes.join()
                  }
                >
                  {tr('Save')}
                </Btn>
              </form>
              <div className="flex items-center gap-[0.5rem]">
                <label htmlFor="ts-exit" className="w-[9.5rem] shrink-0 text-ink-2">
                  {tr('Exit node')}
                </label>
                <select
                  id="ts-exit"
                  value={exit?.id ?? ''}
                  disabled={busy || !on}
                  onChange={(e) => {
                    const p = d.peers.find((x) => x.id === e.target.value);
                    if (!p)
                      return void change(
                        { exitNode: null },
                        'This server uses its own internet connection again.',
                      );
                    setConfirm({
                      title: tr('Send internet traffic through {name}?', { name: p.name }),
                      body: tr('Everything this server sends to the internet — updates, downloads, its containers — goes through {name} and comes out there. The local network stays reachable directly.', { name: p.name }),
                      confirm: tr('Use exit node'),
                      run: () =>
                        set
                          .mutateAsync({
                            exitNode: p.id,
                            summary: `Tailscale: internet traffic goes through ${p.name}`,
                          })
                          .then(() => setNotice(tr('Internet traffic goes through {name}.', { name: p.name }))),
                    });
                  }}
                  className={`${FIELD} flex-1`}
                >
                  <option value="">{tr('None — this server uses its own internet connection')}</option>
                  {d.peers
                    .filter((p) => p.exitNodeOption)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.addresses[0]}){p.online ? '' : tr(' — offline')}
                      </option>
                    ))}
                </select>
              </div>
              <TailscaleDevices peers={d.peers} />
            </>
          )}
        </>
      )}
      {notice && <p className="text-[0.76rem] text-green">{notice}</p>}
      {error && <p className="text-[0.76rem] text-red">{error}</p>}
    </div>
  );
}
