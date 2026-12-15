// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { isIPv4, isIPv6 } from '@servix/validation';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useAddSshIpRule } from '../../api/actions/use-add-ssh-ip-rule';
import type { IpList } from '../ip-rules-card';
import { t } from '@/lib/i18n';

/** Add an address or range to the SSH allow list or block list. */
export function AddIpDialog({ list, myIp, onAdded, onClose }: { list: IpList; myIp: string | null; onAdded: (msg: string) => void; onClose: () => void }) {
  const add = useAddSshIpRule();
  const [which, setWhich] = useState<IpList>(list);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string>();
  const [a, p] = address.split('/');
  const ok = (isIPv4(a ?? '') || isIPv6(a ?? '')) && (p === undefined || /^\d{1,3}$/.test(p));
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      await add.mutateAsync({ list: which, address, description });
      onAdded(`${which === 'allowed' ? 'Allowed' : 'Blocked'} ${address} for SSH.`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add IP Address')}
      subtitle={which === 'allowed' ? t('Once any address is allowed, SSH accepts logins only from allowed addresses (and this server itself).') : t('Logins from blocked addresses are refused.')}
      width="32rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="add-ip" variant="solid" disabled={add.isPending || !ok} className="h-[2.3rem] px-[1.2rem]">
            {add.isPending ? t('Saving…') : which === 'allowed' ? t('Allow') : t('Block')}
          </Button>
        </>
      }
    >
      <form id="add-ip" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('List')}>
          <SelectInput value={which} onChange={(e) => setWhich(e.target.value as IpList)}>
            <option value="allowed">{t('Allowed IPs')}</option>
            <option value="blocked">{t('Blocked IPs')}</option>
          </SelectInput>
        </Field>
        <Field label={t('IP address or range')} hint={myIp ? t('Server address: {myIp}', { myIp }) : undefined}>
          <TextInput data-autofocus value={address} onChange={(e) => setAddress(e.target.value.trim())} placeholder="192.168.1.0/24" />
        </Field>
        <div className="lg:col-span-2">
          <Field label={t('Description (optional)')} error={error}>
            <TextInput value={description} maxLength={80} onChange={(e) => setDescription(e.target.value)} placeholder={t('Office network')} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
