// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { useCreateGroup } from '../../api/actions/use-create-group';
import { t } from '@/lib/i18n';

/** Create a group, optionally with members. */
export function GroupDialog({ users, onDone, onClose }: { users: HostUser[]; onDone: (msg: string) => void; onClose: () => void }) {
  const create = useCreateGroup();
  const [name, setName] = useState('');
  const [gid, setGid] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const ok = /^[a-z_][a-z0-9_-]{0,31}$/.test(name) && (!gid || (Number(gid) >= 1 && Number(gid) <= 59999));
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      const g = await create.mutateAsync({ name, gid: gid ? Number(gid) : null, members });
      onDone(`Created group ${g.name} (GID ${g.gid}).`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Create New Group')}
      width="32rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="group-form" variant="solid" disabled={create.isPending || !ok} className="h-[2.3rem] px-[1.2rem]">
            {create.isPending ? t('Creating…') : t('Create Group')}
          </Button>
        </>
      }
    >
      <form id="group-form" onSubmit={go} className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Group name')} error={error}>
          <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value.toLowerCase().trim())} placeholder={t('developers')} />
        </Field>
        <Field label={t('GID (optional)')} hint={t('Next free one when empty')}>
          <TextInput value={gid} onChange={(e) => setGid(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <div className="lg:col-span-2">
          <Field label={t('Members')}>
            <div className="flex max-h-[7rem] flex-wrap gap-[0.35rem] overflow-y-auto rounded-[0.4rem] border border-line-strong p-[0.45rem]">
              {users.map((u) => (
                <label key={u.name} className={`flex cursor-pointer items-center rounded-[0.3rem] border px-[0.45rem] py-[0.15rem] text-[0.74rem] ${members.includes(u.name) ? 'border-brand bg-brand/15 text-white' : 'border-line text-ink'}`}>
                  <input type="checkbox" className="sr-only" checked={members.includes(u.name)} onChange={(e) => setMembers(e.target.checked ? [...members, u.name] : members.filter((x) => x !== u.name))} />
                  {u.name}
                </label>
              ))}
            </div>
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
