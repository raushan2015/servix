// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshUser } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextArea } from '@/components/form/fields';
import { useAddSshKey } from '../../api/actions/use-add-ssh-key';
import { t } from '@/lib/i18n';

/** Paste a public key (the contents of id_ed25519.pub…) for a user. */
export function AddKeyDialog({ users, defaultUser, onAdded, onClose }: { users: SshUser[]; defaultUser?: string; onAdded: (msg: string) => void; onClose: () => void }) {
  const add = useAddSshKey();
  const [user, setUser] = useState(defaultUser ?? users.find((u) => u.uid !== 0)?.name ?? users[0]?.name ?? '');
  const [key, setKey] = useState('');
  const [error, setError] = useState<string>();
  const oneLine = key.trim().replace(/\s*\n\s*/g, ' ');
  const looks = /^(\S+\s+)?(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp\d+|sk-\S+@openssh\.com)\s+[A-Za-z0-9+/=]{20,}/.test(oneLine);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      const k = await add.mutateAsync({ user, key: oneLine });
      onAdded(`Added ${k.label} key ${k.fingerprint} for ${k.user}.`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add SSH Key')}
      subtitle={t("The key is added to the user's authorized_keys file.")}
      width="38rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="add-key" variant="solid" disabled={add.isPending || !looks || !user} className="h-[2.3rem] px-[1.2rem]">
            {add.isPending ? t('Adding…') : t('Add Key')}
          </Button>
        </>
      }
    >
      <form id="add-key" onSubmit={go} className="space-y-[0.8rem]">
        <Field label={t('User')}>
          <SelectInput value={user} onChange={(e) => setUser(e.target.value)}>
            {users.map((u) => (
              <option key={u.name} value={u.name}>
                {u.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Public key')} hint={t('One line starting with ssh-ed25519, ssh-rsa or ecdsa-sha2-… — never the private key.')} error={error}>
          <TextArea data-autofocus value={key} onChange={(e) => setKey(e.target.value)} placeholder={t('ssh-ed25519 AAAAC3Nza… you@laptop')} className="min-h-[7rem] font-mono text-[0.75rem]" />
        </Field>
      </form>
    </Dialog>
  );
}
