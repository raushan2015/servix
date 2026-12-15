// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup, HostUser } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useCreateUser } from '../../api/actions/use-create-user';
import { useUpdateUser } from '../../api/actions/use-update-user';
import { t } from '@/lib/i18n';

/** Create a user, or edit one (full name, shell, groups, sudo). */
export function UserDialog({ user, groups, shells, sudoGroup, onDone, onClose }: { user?: HostUser; groups: HostGroup[]; shells: string[]; sudoGroup: string | null; onDone: (msg: string) => void; onClose: () => void }) {
  const create = useCreateUser();
  const update = useUpdateUser();
  const [name, setName] = useState(user?.name ?? '');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [shell, setShell] = useState(user?.shell ?? (shells.find((s) => /\/bash$/.test(s)) ?? shells[0] ?? '/bin/sh'));
  const [member, setMember] = useState<string[]>(user?.groups.filter((g) => g !== sudoGroup) ?? []);
  const [sudo, setSudo] = useState(user?.sudo ?? false);
  const [password, setPassword] = useState('');
  const [mustChange, setMustChange] = useState(true);
  const [error, setError] = useState<string>();
  const busy = create.isPending || update.isPending;
  const nameOk = /^[a-z_][a-z0-9_-]{0,31}$/.test(name);
  const pwOk = !password || password.length >= 8;
  const choices = groups.filter((g) => g.name !== sudoGroup && g.name !== user?.primaryGroup && (!g.system || ['adm', 'docker', 'libvirt', 'kvm', 'video', 'audio', 'plugdev', 'systemd-journal', 'users', 'sftponly', 'www-data', 'dialout', 'render', 'input', 'lxd', 'incus', 'staff'].includes(g.name) || member.includes(g.name)));
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      if (user) {
        await update.mutateAsync({ name: user.name, fullName, shell, groups: sudo && sudoGroup ? [...member, sudoGroup] : member, sudo });
        onDone(`Saved ${user.name}.`);
      } else {
        await create.mutateAsync({ name, fullName, shell, groups: member, sudo, ...(password ? { password, mustChange } : {}) });
        onDone(`Created ${name}${password ? '' : ' (no password yet: log in with an SSH key, or set one with Change Password)'}.`);
      }
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={user ? t('Edit {name}', { name: user.name }) : t('Create New User')}
      width="36rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="user-form" variant="solid" disabled={busy || !nameOk || !pwOk} className="h-[2.3rem] px-[1.2rem]">
            {busy ? t('Saving…') : user ? t('Save') : t('Create User')}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('User name')} hint={user ? t('User names cannot be changed') : t('Lower-case letters, digits, - and _')}>
          <TextInput data-autofocus value={name} disabled={!!user} onChange={(e) => setName(e.target.value.toLowerCase().trim())} placeholder={t('alice')} invalid={!!name && !nameOk} />
        </Field>
        <Field label={t('Full name')}>
          <TextInput value={fullName} maxLength={100} onChange={(e) => setFullName(e.target.value.replace(/:/g, ''))} placeholder={t('Alice Smith')} />
        </Field>
        <Field label={t('Login shell')}>
          <SelectInput value={shell} onChange={(e) => setShell(e.target.value)}>
            {shells.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Administrator')}>
          <label className="flex h-[2.35rem] items-center gap-[0.5rem] text-[0.82rem] text-ink">
            <input type="checkbox" checked={sudo} disabled={!sudoGroup} onChange={(e) => setSudo(e.target.checked)} />
            {sudoGroup ? t('Can use sudo (member of {sudoGroup})', { sudoGroup }) : t('No sudo group on this server')}
          </label>
        </Field>
        <div className="lg:col-span-2">
          <Field label={t('Groups')}>
            <div className="flex max-h-[6.5rem] flex-wrap gap-[0.35rem] overflow-y-auto rounded-[0.4rem] border border-line-strong p-[0.45rem]">
              {choices.map((g) => (
                <label key={g.name} className={`flex cursor-pointer items-center gap-[0.3rem] rounded-[0.3rem] border px-[0.45rem] py-[0.15rem] text-[0.74rem] ${member.includes(g.name) ? 'border-brand bg-brand/15 text-white' : 'border-line text-ink'}`}>
                  <input type="checkbox" className="sr-only" checked={member.includes(g.name)} onChange={(e) => setMember(e.target.checked ? [...member, g.name] : member.filter((x) => x !== g.name))} />
                  {g.name}
                </label>
              ))}
            </div>
          </Field>
        </div>
        {!user && (
          <>
            <Field label={t('Password (optional)')} hint={t('At least 8 characters. Leave empty for key-only login.')}>
              <TextInput type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!pwOk} />
            </Field>
            <Field label={t('First login')}>
              <label className="flex h-[2.35rem] items-center gap-[0.5rem] text-[0.82rem] text-ink">
                <input type="checkbox" checked={mustChange} disabled={!password} onChange={(e) => setMustChange(e.target.checked)} />
                {t('Must choose a new password')}
              </label>
            </Field>
          </>
        )}
        {error && <p className="lg:col-span-2 text-[0.78rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}
