// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface, NetPending } from '@servix/types';
import { BOND_MODES, isIPv4 } from '@servix/validation';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddGroup } from '../../api/actions/use-add-group';
import { t } from '@/lib/i18n';

const MODE: Record<(typeof BOND_MODES)[number], string> = {
  'active-backup': 'Active-backup — one port works, the other takes over (any switch)',
  '802.3ad': '802.3ad (LACP) — both ports work; the switch must be set up for it',
  'balance-alb': 'Adaptive load balancing — both ports work (any switch)',
  'balance-tlb': 'Transmit load balancing — sending is spread (any switch)',
  'balance-rr': 'Round-robin — packets alternate; needs a static switch group',
  'balance-xor': 'XOR — one port per peer; needs a static switch group',
  broadcast: 'Broadcast — everything on every port',
};

/**
 * The bridge and bond forms of "Add Interface". The ports chosen give their
 * addresses up to the new interface, so the page confirms afterwards that it
 * can still reach the server.
 */
export function AddGroupForm({ kind, ports, primary, taken, onAdded, onBusy, onOk }: { kind: 'bridge' | 'bond'; /** Interfaces that may become ports. */ ports: NetInterface[]; /** The interface this page reaches the server through. */ primary: string | null; taken: string[]; onAdded: (p: NetPending) => void; onBusy: (busy: boolean) => void; onOk: (ok: boolean) => void }) {
  const add = useAddGroup();
  const next = (prefix: string) => `${prefix}${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => !taken.includes(`${prefix}${n}`)) ?? 0}`;
  const [name, setName] = useState(next(kind === 'bridge' ? 'br' : 'bond'));
  const [picked, setPicked] = useState<string[]>([]);
  const [mode, setMode] = useState<(typeof BOND_MODES)[number]>('active-backup');
  const [stp, setStp] = useState(false);
  const [method, setMethod] = useState<'dhcp' | 'static' | 'disabled'>('dhcp');
  const [addr, setAddr] = useState('');
  const [gw, setGw] = useState('');
  const [error, setError] = useState<string>();
  const nameOk = /^[A-Za-z][A-Za-z0-9_.-]{0,14}$/.test(name) && !taken.includes(name);
  const addrOk = method !== 'static' || (/^[\d.]+\/\d{1,2}$/.test(addr) && isIPv4(addr.split('/')[0]!) && (!gw || isIPv4(gw)));
  const ok = nameOk && addrOk && (kind === 'bridge' || picked.length >= 1);
  // The dialog's own button submits this form: it has to know when the form can be sent.
  useEffect(() => onOk(ok), [ok, onOk]);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    onBusy(true);
    try {
      onAdded(await add.mutateAsync({ kind, name, ports: picked, ...(kind === 'bridge' ? { stp } : { mode }), ipv4: { method, addresses: method === 'static' ? [addr] : [], gateway: method === 'static' && gw ? gw : null }, ipv6: { method: 'auto', addresses: [] }, dns: [], mtu: null, routes: [] }));
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    } finally {
      onBusy(false);
    }
  };
  const viaPort = primary && picked.includes(primary);

  return (
    <form id="add-interface" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
      <Field label={t('Name')} hint={taken.includes(name) ? t('Already in use') : t('Up to 15 characters')}>
        <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value.trim())} placeholder={kind === 'bridge' ? 'br0' : 'bond0'} maxLength={15} />
      </Field>
      {kind === 'bond' ? (
        <Field label={t('Mode')}>
          <SelectInput value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            {BOND_MODES.map((m) => (
              <option key={m} value={m}>
                {MODE[m]}
              </option>
            ))}
          </SelectInput>
        </Field>
      ) : (
        <Field label={t('Spanning tree (STP)')}>
          <SelectInput value={stp ? 'on' : 'off'} onChange={(e) => setStp(e.target.value === 'on')}>
            <option value="off">{t('Off — the usual choice')}</option>
            <option value="on">{t('On — only if the bridge could form a loop')}</option>
          </SelectInput>
        </Field>
      )}
      <div className="lg:col-span-2">
        <p className="mb-[0.35rem] text-[0.78rem] text-ink-2">{kind === 'bridge' ? t('Ports (none for a bridge that only VMs and containers plug into)') : t('Ports (two or more to be of use)')}</p>
        <div className="max-h-[9rem] overflow-y-auto rounded-[0.4rem] border border-line">
          {ports.length === 0 && <p className="p-[0.7rem] text-center text-[0.76rem] text-ink-2">{t('No free port: every one is already part of a bridge or bond, or carries a VLAN.')}</p>}
          {ports.map((i) => (
            <label key={i.name} className="flex cursor-pointer items-center gap-[0.6rem] border-b border-white/5 px-[0.7rem] py-[0.4rem] text-[0.78rem] last:border-0 hover:bg-white/[0.03]">
              <input type="checkbox" checked={picked.includes(i.name)} onChange={(e) => setPicked(e.target.checked ? [...picked, i.name] : picked.filter((p) => p !== i.name))} />
              <span className="w-[8rem] shrink-0 truncate font-mono text-white">{i.name}</span>
              <span className="min-w-0 flex-1 truncate text-ink-2">
                {i.typeLabel}
                {i.ipv4[0] ? ` · ${i.ipv4[0].cidr}` : ''}
                {i.name === primary ? t(' · this page uses it') : ''}
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="lg:col-span-2">
        <Field label={t('IPv4 of {v1}', { v1: name || 'the new interface' })}>
          <SelectInput value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <option value="dhcp">{t('Automatic (DHCP)')}</option>
            <option value="static">{t('Manual (Static IP)')}</option>
            <option value="disabled">{t('No IPv4 address')}</option>
          </SelectInput>
        </Field>
      </div>
      {method === 'static' && (
        <>
          <Field label={t('Address / prefix')}>
            <TextInput value={addr} onChange={(e) => setAddr(e.target.value.trim())} placeholder="10.10.0.2/24" />
          </Field>
          <Field label={t('Gateway (optional)')}>
            <TextInput value={gw} onChange={(e) => setGw(e.target.value.trim())} />
          </Field>
        </>
      )}
      {picked.length > 0 && (
        <p className={`lg:col-span-2 text-[0.76rem] ${viaPort ? 'text-amber' : 'text-ink-2'}`}>
          {picked.join(', ')} {picked.length === 1 ? t('gives up its') : t('give up their')} {t('own addresses;')} {name || t('the new interface')} {t('takes the settings above.')}
          {viaPort ? t(' This page reaches the server through {primary}: give {name} the address the server should keep. If the page cannot reach it afterwards, the change is undone after two minutes.', { primary, name }) : ''}
        </p>
      )}
      {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
    </form>
  );
}
