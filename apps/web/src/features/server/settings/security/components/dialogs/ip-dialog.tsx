// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import { Button } from '@servix/ui';
import { isIPv4, isIPv6 } from '@servix/validation';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddFirewallRule } from '../../api/actions/use-add-firewall-rule';
import { useBanIp } from '../../api/actions/use-ban-ip';
import { t } from '@/lib/i18n';

type Mode = 'allow' | 'block' | 'ban';

/**
 * Add IP: allow or block an address/range in the firewall (permanent), or
 * ban it through Fail2ban (expires after the jail's ban time).
 */
export function IpDialog({ start, firewall, fail2ban, onPending, onDone, onClose }: { start: 'allowed' | 'blocked'; firewall: boolean; fail2ban: boolean; onPending: (p: NetPending) => void; onDone: (msg: string) => void; onClose: () => void }) {
  const rule = useAddFirewallRule();
  const ban = useBanIp();
  const [mode, setMode] = useState<Mode>(start === 'allowed' ? 'allow' : firewall ? 'block' : 'ban');
  const [ip, setIp] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [a, p] = ip.split('/');
  const ok = (isIPv4(a ?? '') || isIPv6(a ?? '')) && (mode !== 'ban' ? p === undefined || /^\d{1,3}$/.test(p) : p === undefined);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      if (mode === 'ban') {
        await ban.mutateAsync({ ip });
        onDone(`Banned ${ip} (Fail2ban).`);
      } else onPending(await rule.mutateAsync({ action: mode === 'allow' ? 'allow' : 'deny', direction: 'in', protocol: 'any', source: ip, port: '', description: reason || (mode === 'allow' ? t('Allowed address') : t('Blocked address')) }));
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add IP Address')}
      width="32rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="ip-form" variant="solid" disabled={rule.isPending || ban.isPending || !ok} className="h-[2.3rem] px-[1.2rem]">
            {mode === 'allow' ? t('Allow') : mode === 'block' ? t('Block') : t('Ban')}
          </Button>
        </>
      }
    >
      <form id="ip-form" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('What to do')}>
          <SelectInput value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="allow" disabled={!firewall}>
              {t('Allow (firewall)')}
            </option>
            <option value="block" disabled={!firewall}>
              {t('Block (firewall, permanent)')}
            </option>
            <option value="ban" disabled={!fail2ban}>
              {t('Ban (Fail2ban, temporary)')}
            </option>
          </SelectInput>
        </Field>
        <Field label={t('IP address or range')}>
          <TextInput data-autofocus value={ip} onChange={(e) => setIp(e.target.value.trim())} placeholder={mode === 'ban' ? '203.0.113.10' : '203.0.113.0/24'} />
        </Field>
        {mode !== 'ban' && (
          <div className="lg:col-span-2">
            <Field label={t('Reason')}>
              <TextInput value={reason} maxLength={60} onChange={(e) => setReason(e.target.value.replace(/'/g, ''))} placeholder={t('SSH brute force')} />
            </Field>
          </div>
        )}
        {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}
