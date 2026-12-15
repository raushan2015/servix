// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup, HostUser } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput } from '@/components/form/fields';
import { useAddGroupMember } from '../../api/actions/use-add-group-member';
import { t } from '@/lib/i18n';

export function AddMemberDialog({ group, users, onDone, onClose }: { group: HostGroup; users: HostUser[]; onDone: (msg: string) => void; onClose: () => void }) {
  const add = useAddGroupMember();
  const candidates = users.filter((u) => !group.members.includes(u.name));
  const [user, setUser] = useState(candidates[0]?.name ?? '');
  const [error, setError] = useState<string>();
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      await add.mutateAsync({ group: group.name, user });
      onDone(`Added ${user} to ${group.name}. It applies to their next login.`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add member to {name}', { name: group.name })}
      width="28rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="member-form" variant="solid" disabled={add.isPending || !user} className="h-[2.3rem] px-[1.2rem]">
            {add.isPending ? t('Adding…') : t('Add')}
          </Button>
        </>
      }
    >
      <form id="member-form" onSubmit={go}>
        <Field label={t('User')} error={error} hint={candidates.length ? undefined : t('Every user is already a member')}>
          <SelectInput value={user} onChange={(e) => setUser(e.target.value)}>
            {candidates.map((u) => (
              <option key={u.name} value={u.name}>
                {u.name}
                {u.fullName ? ` — ${u.fullName}` : ''}
              </option>
            ))}
          </SelectInput>
        </Field>
      </form>
    </Dialog>
  );
}
