// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MemberRow, MemberWithPassword } from '@servix/types';
import { KeyRound, Pencil, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/shell/avatar';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { roleLabel, timeAgo } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useRemoveMember } from '../api/actions/use-remove-member';
import { useResetMemberPassword } from '../api/actions/use-reset-member-password';
import { useMembers } from '../api/queries';
import { MemberDialog } from '../components/member-dialog';
import { MemberPasswordDialog } from '../components/member-password-dialog';
import { areaLabel, GIVEN_ROLES } from '../member-roles';
import { SectionCard } from './section-card';

const tool = 'flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-[0.35rem] text-ink-2 hover:bg-white/10 hover:text-white disabled:opacity-40';

/** The people of this server: who they are, their role, the parts of My Server they open — and adding, changing and removing them. */
export function UsersRolesSection({ now }: { now: number }) {
  const { data } = useMembers();
  const me = useMe().data;
  const remove = useRemoveMember();
  const reset = useResetMemberPassword();
  const [dialog, setDialog] = useState<
    | { kind: 'add' }
    | { kind: 'edit'; member: MemberRow }
    | { kind: 'password'; member: MemberWithPassword }
    | { kind: 'confirm-reset'; member: MemberRow }
    | { kind: 'confirm-remove'; member: MemberRow }
    | null
  >(null);
  const [error, setError] = useState<string>();
  const isOwner = me?.role === 'owner';
  const mayManage = me?.permissions.includes('members:manage') ?? false;
  // The main administrator stays as it is, nobody changes themselves, and another administrator is the owner's to change.
  const mayChange = (m: MemberRow) => mayManage && m.role !== 'owner' && m.userId !== me?.user.id && (m.role !== 'admin' || isOwner);
  const run = (work: Promise<unknown>) => {
    setError(undefined);
    work.catch((e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message));
  };

  return (
    <div className="grid grid-cols-1 gap-[1rem] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <SectionCard
        title={t('People ({v1})', { v1: data?.length ?? 0 })}
        action={
          mayManage ? (
            <button type="button" onClick={() => setDialog({ kind: 'add' })} className="flex h-[2rem] items-center gap-[0.4rem] rounded-[0.4rem] bg-brand px-[0.8rem] text-[0.8rem] font-medium text-white hover:bg-brand-2">
              <UserPlus className="h-[0.95rem] w-[0.95rem]" /> {t('Add a person')}
            </button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[0.82rem] max-lg:min-w-[36rem]">
            <thead className="text-[0.7rem] text-muted uppercase">
              <tr className="border-b border-line">
                <th className="py-[0.4rem] font-normal">{t('Person')}</th>
                <th className="font-normal">{t('Role')}</th>
                <th className="font-normal">{t('Opens')}</th>
                <th className="font-normal">{t('Last login')}</th>
                <th className="w-[6.2rem]" />
              </tr>
            </thead>
            <tbody>
              {data?.map((m) => (
                <tr key={m.id} className="border-b border-line-soft align-middle">
                  <td className="py-[0.55rem]">
                    <span className="flex items-center gap-[0.6rem]">
                      <Avatar user={{ name: m.name, email: m.email, image: m.image, title: m.title, role: m.role }} className="h-[2rem] w-[2rem] text-[0.7rem]" />
                      <span className="min-w-0">
                        <span className="block truncate text-white">{m.name}</span>
                        <span className="block truncate text-[0.72rem] text-ink-2">{m.email}</span>
                      </span>
                    </span>
                  </td>
                  <td className="text-ink">{roleLabel(m.role)}</td>
                  <td className="text-[0.76rem] text-ink-2">{m.role === 'owner' || m.role === 'admin' ? t('Everything') : m.areas.length ? m.areas.map(areaLabel).join(', ') : t('The Dashboard only')}</td>
                  <td className="text-ink-2" suppressHydrationWarning>
                    {m.lastLoginAt ? timeAgo(m.lastLoginAt, now) : t('Never')}
                  </td>
                  <td>
                    {mayChange(m) && (
                      <span className="flex justify-end gap-[0.15rem]">
                        <button type="button" className={tool} title={t('Change role and parts')} aria-label={t('Change {name}', { name: m.name })} onClick={() => setDialog({ kind: 'edit', member: m })}>
                          <Pencil className="h-[0.9rem] w-[0.9rem]" />
                        </button>
                        <button
                          type="button"
                          className={tool}
                          title={t('New password')}
                          aria-label={t('New password for {name}', { name: m.name })}
                          disabled={reset.isPending}
                          onClick={() => setDialog({ kind: 'confirm-reset', member: m })}
                        >
                          <KeyRound className="h-[0.9rem] w-[0.9rem]" />
                        </button>
                        <button
                          type="button"
                          className={`${tool} hover:bg-red/10 hover:text-red`}
                          title={t('Remove')}
                          aria-label={t('Remove {name}', { name: m.name })}
                          disabled={remove.isPending}
                          onClick={() => setDialog({ kind: 'confirm-remove', member: m })}
                        >
                          <Trash2 className="h-[0.9rem] w-[0.9rem]" />
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error && <p className="mt-[0.6rem] text-[0.78rem] text-red">{error}</p>}
      </SectionCard>
      <SectionCard title={t('Roles')}>
        <ul className="space-y-[0.8rem]">
          <li>
            <p className="text-[0.84rem] text-white">{roleLabel('owner')}</p>
            <p className="mt-[0.15rem] text-[0.76rem] leading-[1.1rem] text-ink-2">{t('The first account of the server. Everything, and the only one who adds or removes administrators. It cannot be changed or removed here.')}</p>
          </li>
          {[...GIVEN_ROLES].reverse().map((r) => (
            <li key={r.id}>
              <p className="text-[0.84rem] text-white">{r.label}</p>
              <p className="mt-[0.15rem] text-[0.76rem] leading-[1.1rem] text-ink-2">{r.about}</p>
            </li>
          ))}
        </ul>
      </SectionCard>
      {dialog?.kind === 'add' && <MemberDialog mayGiveAdmin={isOwner} onAdded={(m) => setTimeout(() => setDialog({ kind: 'password', member: m }))} onClose={() => setDialog((d) => (d?.kind === 'add' ? null : d))} />}
      {dialog?.kind === 'edit' && <MemberDialog member={dialog.member} mayGiveAdmin={isOwner} onAdded={() => undefined} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'password' && <MemberPasswordDialog member={dialog.member} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm-reset' && (
        <ConfirmDialog
          title={t('New password for {name}', { name: dialog.member.name })}
          body={t('Give {name} a new password? They are signed out everywhere, and two-factor sign-in is switched off for them.', { name: dialog.member.name })}
          confirm={t('New password')}
          onConfirm={() => reset.mutateAsync(dialog.member.id).then((r) => setTimeout(() => setDialog({ kind: 'password', member: r })))}
          onClose={() => setDialog((d) => (d?.kind === 'confirm-reset' ? null : d))}
        />
      )}
      {dialog?.kind === 'confirm-remove' && (
        <ConfirmDialog
          title={t('Remove {name}', { name: dialog.member.name })}
          body={t('Remove {name}? Their account is deleted and they are signed out at once.', { name: dialog.member.name })}
          confirm={t('Remove')}
          onConfirm={() => remove.mutateAsync(dialog.member.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
