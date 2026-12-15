// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface, NetPending } from '@servix/types';
import { isIPv4 } from '@servix/validation';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddVlan } from '../../api/actions/use-add-vlan';
import { t } from '@/lib/i18n';

/** The VLAN form of "Add Interface": a tagged network on one of the server's ports. */
export function AddVlanForm({ parents, onAdded, onBusy, onOk }: { parents: NetInterface[]; onAdded: (p: NetPending) => void; onBusy: (busy: boolean) => void; onOk: (ok: boolean) => void }) {
  const add = useAddVlan();
  const [parent, setParent] = useState(parents[0]?.name ?? '');
  const [id, setId] = useState('');
  const [method, setMethod] = useState<'dhcp' | 'static' | 'disabled'>('dhcp');
  const [addr, setAddr] = useState('');
  const [gw, setGw] = useState('');
  const [error, setError] = useState<string>();
  const vid = Number(id);
  const addrOk = method !== 'static' || (/^[\d.]+\/\d{1,2}$/.test(addr) && isIPv4(addr.split('/')[0]!) && (!gw || isIPv4(gw)));
  const ok = !!parent && Number.isInteger(vid) && vid >= 1 && vid <= 4094 && addrOk;
  // The dialog's own button submits this form: it has to know when the form can be sent.
  useEffect(() => onOk(ok), [ok, onOk]);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    onBusy(true);
    try {
      const p = await add.mutateAsync({ parent, vlanId: vid, ipv4: { method, addresses: method === 'static' ? [addr] : [], gateway: method === 'static' && gw ? gw : null }, ipv6: { method: 'auto', addresses: [] }, dns: [], mtu: null, routes: [] });
      onAdded(p);
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    } finally {
      onBusy(false);
    }
  };
  return (
    <form id="add-interface" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
      <Field label={t('Parent interface')}>
        <SelectInput value={parent} onChange={(e) => setParent(e.target.value)}>
          {parents.map((i) => (
            <option key={i.name} value={i.name}>
              {i.name} ({i.typeLabel})
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label={t('VLAN ID')} hint="1–4094">
        <TextInput data-autofocus value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} placeholder="10" />
      </Field>
      <div className="lg:col-span-2">
        <Field label={t('IPv4')}>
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
      {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
    </form>
  );
}
