// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FirewallStatus, NetPending } from '@servix/types';
import { Button } from '@servix/ui';
import { isIPv4, isIPv6 } from '@servix/validation';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddFirewallRule } from '../../api/actions/use-add-firewall-rule';
import { t } from '@/lib/i18n';

/** Add a firewall rule; the page confirms afterwards that it can still reach the server. */
export function AddRuleDialog({ f, preset, onAdded, onClose }: { f: FirewallStatus; preset?: { action?: 'allow' | 'deny'; source?: string }; onAdded: (p: NetPending) => void; onClose: () => void }) {
  const add = useAddFirewallRule();
  const [action, setAction] = useState<'allow' | 'deny' | 'reject' | 'limit'>(preset?.action ?? 'allow');
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [protocol, setProtocol] = useState<'tcp' | 'udp' | 'any'>('tcp');
  const [port, setPort] = useState('');
  const [source, setSource] = useState(preset?.source ?? '');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string>();
  const [a, p] = source.split('/');
  const srcOk = !source || ((isIPv4(a ?? '') || isIPv6(a ?? '')) && (p === undefined || /^\d{1,3}$/.test(p)));
  const portOk = !port || /^\d{1,5}([:-]\d{1,5})?$/.test(port);
  const ok = srcOk && portOk && (!!port || !!source);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      onAdded(await add.mutateAsync({ action, direction, protocol: port ? protocol : 'any', port, source, description }));
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add Firewall Rule')}
      subtitle={t('{backend} · default incoming {v2}, outgoing {v3}', { backend: f.backend, v2: f.defaultIncoming ?? '?', v3: f.defaultOutgoing ?? '?' })}
      width="34rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="rule-form" variant="solid" disabled={add.isPending || !ok} className="h-[2.3rem] px-[1.2rem]">
            {add.isPending ? t('Adding…') : t('Add Rule')}
          </Button>
        </>
      }
    >
      <form id="rule-form" onSubmit={go} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.8rem]">
        <Field label={t('Action')}>
          <SelectInput value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
            <option value="allow">{t('Allow')}</option>
            <option value="deny">{t('Deny (drop)')}</option>
            <option value="reject">{t('Reject')}</option>
            {f.backend === 'ufw' && <option value="limit">{t('Limit (rate)')}</option>}
          </SelectInput>
        </Field>
        <Field label={t('Direction')}>
          <SelectInput value={direction} disabled={f.backend === 'firewalld'} onChange={(e) => setDirection(e.target.value as 'in' | 'out')}>
            <option value="in">{t('Incoming')}</option>
            <option value="out">{t('Outgoing')}</option>
          </SelectInput>
        </Field>
        <Field label={t('Protocol')}>
          <SelectInput value={protocol} onChange={(e) => setProtocol(e.target.value as typeof protocol)}>
            <option value="tcp">{t('TCP')}</option>
            <option value="udp">{t('UDP')}</option>
            <option value="any">{t('Any')}</option>
          </SelectInput>
        </Field>
        <Field label={t('Port or range')} hint={t('22, 8000:8100 — empty = all ports')}>
          <TextInput data-autofocus value={port} onChange={(e) => setPort(e.target.value.trim())} placeholder="443" invalid={!portOk} />
        </Field>
        <div className="lg:col-span-2">
          <Field label={direction === 'in' ? t('From (source)') : t('To (destination)')} hint={t('Empty = anywhere')}>
            <TextInput value={source} onChange={(e) => setSource(e.target.value.trim())} placeholder="192.168.1.0/24" invalid={!srcOk} />
          </Field>
        </div>
        <div className="lg:col-span-3">
          <Field label={t('Description')} error={error}>
            <TextInput value={description} maxLength={60} onChange={(e) => setDescription(e.target.value.replace(/'/g, ''))} placeholder={t('Web server')} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
