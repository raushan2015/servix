// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { WireguardTunnel } from '@servix/types';
import { Btn } from '../../../components/btn';
import { useAddWireguardPeer } from '../../api/actions/use-add-wireguard-peer';
import { t as tr } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';
const ENDPOINT_KEY = 'servix.wireguard.endpoint';
/** Where versions before 1.0.314 kept it. */
const OLD_ENDPOINT_KEY = 'techshan.wireguard.endpoint';
const remembered = () => {
  try {
    return window.localStorage.getItem(ENDPOINT_KEY) ?? window.localStorage.getItem(OLD_ENDPOINT_KEY);
  } catch {
    return null;
  }
};

/** A new device of a tunnel: its name, the address it reaches this server at, and what it sends through the tunnel. */
export function WireguardPeerForm({ tunnel: t, onAdded, onCancel }: { tunnel: WireguardTunnel; onAdded: (name: string, config: string) => void; onCancel: () => void }) {
  const add = useAddWireguardPeer();
  const [name, setName] = useState('');
  // The address this page is open at is the best first guess of how the server is reached.
  const [endpoint, setEndpoint] = useState(() => remembered() ?? (typeof window === 'undefined' ? '' : window.location.hostname));
  const [allowed, setAllowed] = useState<'all' | 'tunnel'>(t.nat ? 'all' : 'tunnel');
  const [dns, setDns] = useState('1.1.1.1');
  const [error, setError] = useState<string>();
  const problem = !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(name) ? 'Name the device: letters, digits, spaces, . _ -' : t.peers.some((p) => p.name?.toLowerCase() === name.toLowerCase()) ? `${t.name} already has a device named ${name}` : !endpoint ? 'Give the address the device reaches this server at' : null;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(endpoint);

  return (
    <form
      className="border-t border-white/5 bg-ink/10 px-[0.7rem] py-[0.7rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        add
          .mutateAsync({ tunnel: t.name, name, endpoint, allowed, ...(allowed === 'all' && dns && { dns }) })
          .then((r) => {
            try {
              window.localStorage.setItem(ENDPOINT_KEY, endpoint);
            } catch {
              // Private window: the address is simply typed again next time.
            }
            onAdded(r.name, r.config);
          })
          .catch((err: Error) => err.message !== 'Cancelled' && setError(err.message || tr('The device could not be added')));
      }}
    >
      <div className="flex items-center gap-[0.5rem]">
        <input data-autofocus aria-label={tr('Device name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={tr('Device: Phone, Laptop, Office')} className={`${FIELD} w-[13rem] max-lg:max-w-full`} />
        <input aria-label={tr('Address of this server')} value={endpoint} onChange={(e) => setEndpoint(e.target.value.trim())} placeholder={tr('This server from outside: vpn.example.com or 203.0.113.7')} className={`${FIELD} flex-1 font-mono`} />
      </div>
      <div className="mt-[0.5rem] flex items-center gap-[0.5rem]">
        <select aria-label={tr('What goes through the tunnel')} value={allowed} onChange={(e) => setAllowed(e.target.value as typeof allowed)} className={`${FIELD} flex-1`}>
          <option value="all">{tr("All of the device's traffic goes through this server")}</option>
          <option value="tunnel">{tr('Only traffic to this server and the other devices (')}{t.addresses[0] ?? tr('the tunnel')})</option>
        </select>
        {allowed === 'all' && <input aria-label={tr('DNS servers')} value={dns} onChange={(e) => setDns(e.target.value)} placeholder={tr('DNS: 1.1.1.1')} className={`${FIELD} w-[11rem] font-mono`} />}
      </div>
      <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
        <p className={`min-w-0 flex-1 truncate text-[0.74rem] ${error ? 'text-red' : 'text-amber'}`} title={error}>
          {error ?? problem ?? (allowed === 'all' && !t.nat ? tr('{name} does not pass traffic on: the device would have no internet while connected.', { name: t.name }) : local ? tr('{endpoint} is a private address: the device will only connect while it is on the same network.', { endpoint }) : null)}
        </p>
        <Btn onClick={onCancel}>{tr('Cancel')}</Btn>
        <Btn type="submit" variant="primary" disabled={!!problem || add.isPending}>
          {add.isPending ? tr('Adding…') : tr('Add device')}
        </Btn>
      </div>
    </form>
  );
}
