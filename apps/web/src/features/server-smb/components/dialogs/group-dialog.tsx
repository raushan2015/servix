// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGroup, SmbUser } from '@servix/types';
import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { useCreateSmbGroup } from '../../api/actions/use-create-smb-group';
import { useSetGroupMembers } from '../../api/actions/use-set-group-members';
import { t } from '@/lib/i18n';

/** Add a group, or change who is in it. */
export function GroupDialog({ group, users, onClose }: { group?: SmbGroup; users: SmbUser[]; onClose: () => void }) {
  const create = useCreateSmbGroup();
  const members = useSetGroupMembers();
  const [name, setName] = useState(group?.name ?? '');
  const [picked, setPicked] = useState<string[]>(group?.members ?? []);
  const toggle = (u: string) => setPicked((m) => (m.includes(u) ? m.filter((x) => x !== u) : [...m, u]));
  return (
    <FormDialog id="smb-group" title={group ? t('Members of {name}', { name: group.name }) : t('Add Group')} submit={group ? t('Save') : t('Add Group')} disabled={!name} onSubmit={() => (group ? members : create).mutateAsync({ name, members: picked })} onClose={onClose}>
      {!group && (
        <Field label={t('Group name')} hint={t('Use it to give several people the same access (e.g. family, admins).')}>
          <TextInput data-autofocus value={name} maxLength={32} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} placeholder={t('family')} />
        </Field>
      )}
      <div>
        <p className="mb-[0.4rem] text-[0.8rem] text-ink-2">{t('Members')}</p>
        {users.length ? (
          <div className="flex flex-wrap gap-[0.4rem]">
            {users.map((u) => (
              <button key={u.name} type="button" aria-pressed={picked.includes(u.name)} onClick={() => toggle(u.name)} className={`rounded-full border px-[0.7rem] py-[0.2rem] text-[0.8rem] ${picked.includes(u.name) ? 'border-brand bg-brand/25 text-white' : 'border-line-strong text-ink hover:border-brand/60'}`}>
                {u.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[0.82rem] text-ink-2">{t('Add Samba users first.')}</p>
        )}
      </div>
    </FormDialog>
  );
}
