// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Area } from '@servix/permissions';
import type { MemberRow, MemberWithPassword } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';
import { useAddMember } from '../api/actions/use-add-member';
import { useUpdateMember } from '../api/actions/use-update-member';
import { AREA_LABELS, defaultAreas, GIVEN_ROLES } from '../member-roles';

type GivenRole = (typeof GIVEN_ROLES)[number]['id'];

/**
 * Add a person to the server, or change what one may do: their role, and — for a viewer or an operator — the
 * parts of My Server they open. `mayGiveAdmin`: only the main administrator makes another administrator.
 */
export function MemberDialog({ member, mayGiveAdmin, onAdded, onClose }: { member?: MemberRow; mayGiveAdmin: boolean; onAdded: (m: MemberWithPassword) => void; onClose: () => void }) {
  const add = useAddMember();
  const update = useUpdateMember();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<GivenRole>((member?.role as GivenRole | undefined) ?? 'viewer');
  const [areas, setAreas] = useState<string[]>(member ? member.areas : defaultAreas('viewer'));
  const admin = role === 'admin';
  const roles = GIVEN_ROLES.filter((r) => r.id !== 'admin' || mayGiveAdmin);

  const pickRole = (next: GivenRole) => {
    setRole(next);
    // A new person starts from what is usual for the role; someone being changed keeps what they have.
    if (!member) setAreas(defaultAreas(next));
  };
  const toggle = (id: Area) => setAreas((cur) => (cur.includes(id) ? cur.filter((a) => a !== id) : [...cur, id]));
  const chosen = AREA_LABELS.filter((a) => areas.includes(a.id)).map((a) => a.id);

  return (
    <FormDialog
      id="member-form"
      title={member ? t('Change {name}', { name: member.name }) : t('Add a person')}
      subtitle={member ? member.email : t('They get an account on this server and a first password to sign in with.')}
      submit={member ? t('Save') : t('Add')}
      disabled={!member && (name.trim().length < 2 || !email.includes('@'))}
      onSubmit={async () => {
        if (member) await update.mutateAsync({ id: member.id, role, areas: chosen });
        else onAdded(await add.mutateAsync({ name: name.trim(), email: email.trim(), role, areas: chosen }));
      }}
      onClose={onClose}
    >
      <div className="space-y-[0.9rem]">
        {!member && (
          <>
            <Field label={t('Name')} required>
              <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
            </Field>
            <Field label={t('Email')} required hint={t('What they sign in with.')}>
              <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={320} autoComplete="off" />
            </Field>
          </>
        )}
        <Field label={t('Role')} hint={GIVEN_ROLES.find((r) => r.id === role)?.about}>
          <SelectInput value={role} onChange={(e) => pickRole(e.target.value as GivenRole)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <fieldset>
          <legend className="mb-[0.35rem] text-[0.8rem] text-ink-2">{t('Parts of the server they open')}</legend>
          {admin ? (
            <p className="text-[0.8rem] text-ink-2">{t('An administrator opens all of it.')}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.45rem]">
                {AREA_LABELS.map((a) => (
                  <label key={a.id} className="flex items-center gap-[0.5rem] text-[0.85rem] text-ink">
                    <input type="checkbox" checked={areas.includes(a.id)} onChange={() => toggle(a.id)} />
                    {a.label}
                  </label>
                ))}
              </div>
              <p className="mt-[0.5rem] text-[0.72rem] text-muted">{t('The Dashboard is always open. Files shows what is in the folders of the server; Server Settings shows its configuration.')}</p>
            </>
          )}
        </fieldset>
      </div>
    </FormDialog>
  );
}
