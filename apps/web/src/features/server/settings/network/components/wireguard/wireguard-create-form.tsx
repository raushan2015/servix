// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { WireguardOverview } from '@servix/types';
import { Btn } from '../../../components/btn';
import { useCreateWireguardTunnel } from '../../api/actions/use-create-wireguard-tunnel';
import { useImportWireguardTunnel } from '../../api/actions/use-import-wireguard-tunnel';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';
const NAME = /^[A-Za-z][A-Za-z0-9_-]{0,14}$/;
const ADDRESS = /^(\d{1,3}\.){3}\d{1,3}\/(1[6-9]|2\d|30)$/;

/** A new tunnel: one that devices connect to, or one this server uses to connect out (from a file). */
export function WireguardCreateForm({ suggestion, taken, onDone, onCancel }: { suggestion: WireguardOverview['suggestion']; taken: string[]; onDone: (message: string) => void; onCancel: () => void }) {
  const create = useCreateWireguardTunnel();
  const importTunnel = useImportWireguardTunnel();
  const [mode, setMode] = useState<'server' | 'import'>('server');
  const [name, setName] = useState(suggestion.name);
  const [address, setAddress] = useState(suggestion.address);
  const [port, setPort] = useState(String(suggestion.listenPort));
  const [nat, setNat] = useState(true);
  const [config, setConfig] = useState('');
  const [error, setError] = useState<string>();
  const routesAll = /AllowedIPs\s*=.*(0\.0\.0\.0\/0|::\/0)/i.test(config);
  const problem = !NAME.test(name)
    ? 'The name starts with a letter and uses letters, digits, - and _ (at most 15)'
    : taken.includes(name)
      ? `A tunnel named ${name} already exists`
      : mode === 'server'
        ? !ADDRESS.test(address)
          ? 'The address looks like 10.8.0.1/24'
          : !(Number(port) >= 1 && Number(port) <= 65535)
            ? 'The port is a number from 1 to 65535'
            : null
        : !/\[Interface\]/i.test(config) || !/\[Peer\]/i.test(config)
          ? 'Paste the whole file: it has an [Interface] and a [Peer] block'
          : null;
  const pending = create.isPending || importTunnel.isPending;
  const fail = (fallback: string) => (e: Error) => {
    if (e.message !== 'Cancelled') setError(e.message || fallback);
  };

  return (
    <form
      className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        if (mode === 'server')
          create
            .mutateAsync({ name, address, listenPort: Number(port), nat })
            .then((r) => onDone(`${r.name} is running and starts with the server. Add the devices that may connect.`))
            .catch(fail(t('The tunnel could not be created')));
        else
          importTunnel
            .mutateAsync({ name, config })
            .then((r) => onDone(`${r.name} was saved. Start it when you are ready.`))
            .catch(fail(t('The file could not be imported')));
      }}
    >
      <div className="flex items-center gap-[0.5rem]">
        <select aria-label={t('Kind of tunnel')} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className={`${FIELD} w-[23rem] max-lg:max-w-full`}>
          <option value="server">{t('Devices connect to this server (phones, laptops, sites)')}</option>
          <option value="import">{t('This server connects out — from a .conf file')}</option>
        </select>
        <input data-autofocus aria-label={t('Tunnel name')} value={name} onChange={(e) => setName(e.target.value.trim())} maxLength={15} placeholder={t('wg0')} className={`${FIELD} w-[7rem] font-mono`} />
        {mode === 'server' && (
          <>
            <input aria-label={t('Address of this server in the tunnel')} value={address} onChange={(e) => setAddress(e.target.value.trim())} placeholder="10.8.0.1/24" className={`${FIELD} flex-1 font-mono`} />
            <input aria-label={t('UDP port')} value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} placeholder="51820" className={`${FIELD} w-[5.5rem] font-mono`} />
          </>
        )}
      </div>
      {mode === 'server' ? (
        <label className="mt-[0.6rem] flex cursor-pointer items-start gap-[0.45rem] text-[0.76rem] text-ink-2">
          <input type="checkbox" className="mt-[0.15rem]" checked={nat} onChange={(e) => setNat(e.target.checked)} />
          <span>
            {t("Let the devices reach the internet and this server's network through the tunnel.")}
            <span className="block text-[0.72rem] text-muted">{t('Left off, they reach this server and each other only. The UDP port')} {port || '…'} {t('has to be reachable from outside: forward it on the router, and allow it under Security when the firewall is on.')}</span>
          </span>
        </label>
      ) : (
        <>
          <textarea aria-label={t('Configuration file')} value={config} onChange={(e) => setConfig(e.target.value)} rows={7} spellCheck={false} placeholder={'[Interface]\nPrivateKey = …\nAddress = …\n\n[Peer]\nPublicKey = …\nEndpoint = …\nAllowedIPs = …'} className="mt-[0.5rem] w-full rounded-[0.35rem] border border-line bg-panel-2 p-[0.55rem] font-mono text-[0.72rem] leading-[1.1rem] text-white placeholder:text-subtle" />
          {routesAll && <p className="mt-[0.3rem] text-[0.74rem] text-amber">{t("This file sends all of the server's traffic through the tunnel (AllowedIPs 0.0.0.0/0). Once started, the server may no longer be reachable from outside at its usual address — this page included.")}</p>}
        </>
      )}
      <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
        <p className={`min-w-0 flex-1 truncate text-[0.74rem] ${error ? 'text-red' : 'text-ink-2'}`} title={error}>
          {error ?? problem}
        </p>
        <Btn onClick={onCancel}>{t('Cancel')}</Btn>
        <Btn type="submit" variant="primary" disabled={!!problem || pending}>
          {pending ? t('Working…') : mode === 'server' ? t('Create and start') : t('Import')}
        </Btn>
      </div>
    </form>
  );
}
