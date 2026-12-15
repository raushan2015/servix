// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGroup, SmbUser } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useCreateSmbUser } from '../../api/actions/use-create-smb-user';
import { useUpdateSmbUser } from '../../api/actions/use-update-smb-user';
import { t } from '@/lib/i18n';

/** Add a Samba user, or change one's password / groups / enabled state. */
export function UserDialog({ user, groups, onClose }: { user?: SmbUser; groups: SmbGroup[]; onClose: () => void }) {
  const create = useCreateSmbUser();
  const update = useUpdateSmbUser();
  const [name, setName] = useState(user?.name ?? '');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [password, setPassword] = useState('');
  const [enabled, setEnabled] = useState(user?.enabled ?? true);
  const [member, setMember] = useState<string[]>(user?.groups ?? []);
  const [newGroup, setNewGroup] = useState('');
  const short = password !== '' && password.length < 8;
  const allGroups = [...new Set([...groups.map((g) => g.name), ...member])];
  const toggle = (g: string) => setMember((m) => (m.includes(g) ? m.filter((x) => x !== g) : [...m, g]));
  return (
    <FormDialog
      id="smb-user"
      title={user ? t('Edit {name}', { name: user.name }) : t('Add User')}
      subtitle={user ? t('Leave the password empty to keep it.') : t('Creates a login-less account on the server with a Samba password.')}
      submit={user ? t('Save') : t('Add User')}
      disabled={!name || short || (!user && !password)}
      onSubmit={() => (user ? update.mutateAsync({ name, ...(password && { password }), enabled, groups: member }) : create.mutateAsync({ name, fullName, password, groups: member }))}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Username')} hint={t('Lowercase letters, digits, - and _.')}>
          <TextInput data-autofocus={!user} value={name} disabled={!!user} maxLength={32} onChange={(e) => setName(e.target.value.toLowerCase())} placeholder={t('student')} autoComplete="off" />
        </Field>
        <Field label={t('Full name')}>
          <TextInput value={fullName} disabled={!!user} maxLength={60} onChange={(e) => setFullName(e.target.value)} placeholder={t('Optional')} />
        </Field>
      </div>
      <Field label={user ? t('New password') : t('Password')} error={short ? 'At least 8 characters' : undefined}>
        <TextInput data-autofocus={!!user} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" invalid={short} />
      </Field>
      <div>
        <p className="mb-[0.4rem] text-[0.8rem] text-ink-2">{t('Groups')}</p>
        <div className="flex flex-wrap gap-[0.4rem]">
          {allGroups.map((g) => (
            <button key={g} type="button" aria-pressed={member.includes(g)} onClick={() => toggle(g)} className={`rounded-full border px-[0.7rem] py-[0.2rem] text-[0.8rem] ${member.includes(g) ? 'border-brand bg-brand/25 text-white' : 'border-line-strong text-ink hover:border-brand/60'}`}>
              {g}
            </button>
          ))}
          <input
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newGroup) {
                e.preventDefault();
                setMember((m) => [...new Set([...m, newGroup])]);
                setNewGroup('');
              }
            }}
            placeholder={t('+ new group, Enter')}
            aria-label={t('New group')}
            className="h-[1.8rem] w-[9rem] rounded-full border border-dashed border-line-strong bg-transparent px-[0.7rem] text-[0.8rem] text-ink outline-none focus:border-brand"
          />
        </div>
      </div>
      {user && (
        <label className="flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {t('Account enabled')}
        </label>
      )}
    </FormDialog>
  );
}
