// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup, HostTask, HostUser } from '@servix/types';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { HostTaskDialog } from '../components/host-task-dialog';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { downloadText } from '../settings-format';
import { useFeedback } from '../use-feedback';
import { useDeleteGroup } from './api/actions/use-delete-group';
import { useDeleteUser } from './api/actions/use-delete-user';
import { useInstallSudo } from './api/actions/use-install-sudo';
import { useLockUser } from './api/actions/use-lock-user';
import { useRemoveGroupMember } from './api/actions/use-remove-group-member';
import { useSetLoginPolicy } from './api/actions/use-set-login-policy';
import { useSetSudoSettings } from './api/actions/use-set-sudo-settings';
import { useUpdateUser } from './api/actions/use-update-user';
import { useAccounts } from './api/queries';
import { AccountsStats } from './components/accounts-stats';
import { AddMemberDialog } from './components/dialogs/add-member-dialog';
import { GroupDialog } from './components/dialogs/group-dialog';
import { ImportUsersDialog } from './components/dialogs/import-users-dialog';
import { PasswordDialog } from './components/dialogs/password-dialog';
import { SessionsDialog } from './components/dialogs/sessions-dialog';
import { UserDialog } from './components/dialogs/user-dialog';
import { GroupMembersCard } from './components/group-members-card';
import type { GroupAction } from './components/group-row-menu';
import { GroupsCard } from './components/groups-card';
import { LoginPolicyCard } from './components/login-policy-card';
import { SudoConfigCard } from './components/sudo-config-card';
import type { AccountAction } from './components/user-actions-card';
import { UserActionsCard } from './components/user-actions-card';
import { UserDetailsCard } from './components/user-details-card';
import type { UserAction } from './components/user-row-menu';
import { UsersCard, visibleUser } from './components/users-card';
import { usersCsv } from './users-csv';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'user'; user?: HostUser }
  | { kind: 'password'; user: string }
  | { kind: 'group' }
  | { kind: 'member'; group: HostGroup }
  | { kind: 'sessions' }
  | { kind: 'import' }
  | { kind: 'sudoers' }
  | { kind: 'task'; title: string; id: string }
  | { kind: 'confirm'; title: string; body: string; confirm: string; option?: string; run: (opt: boolean) => Promise<unknown> }
  | null;

/** My Server › Settings › Users & Groups (My-server-Settings-Users-Groups.png). */
export function AccountsView() {
  const { activeId, can, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('accounts:manage');
  const acc = useAccounts();
  const os = useServerOverview('summary').data?.system.osName.split(' ')[0];
  const a = acc.data;
  const fetching = acc.isFetching;
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pickedUser, setPickedUser] = useState<string | null>(null);
  const [pickedGroup, setPickedGroup] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sudo' | 'policy' | null>(null);

  const update = useUpdateUser();
  const lock = useLockUser();
  const del = useDeleteUser();
  const delGroup = useDeleteGroup();
  const removeMember = useRemoveGroupMember();
  const sudo = useSetSudoSettings();
  const installSudo = useInstallSudo();
  const policy = useSetLoginPolicy();

  const users = a?.users ?? [];
  const groups = a?.groups ?? [];
  const visible = users.filter(visibleUser);
  const user = users.find((u) => u.name === pickedUser) ?? visible.find((u) => !u.system) ?? visible[0];
  const group = pickedGroup ?? groups.find((g) => g.name === 'docker')?.name ?? groups.find((g) => !g.system)?.name ?? groups[0]?.name ?? null;
  const sudoGroup = ['sudo', 'wheel', 'admin'].find((g) => a?.sudo.groups.includes(g)) ?? a?.sudo.groups[0] ?? null;
  const act = <T,>(b: typeof busy, p: Promise<T>, done: string) => {
    setBusy(b);
    return fb.run(p, done).finally(() => setBusy(null));
  };
  const refresh = () => void invalidate([['server', 'accounts']]);

  const toggleLock = (u: HostUser) =>
    u.locked
      ? void fb.run(lock.mutateAsync({ name: u.name, locked: false }), `${u.name} can log in again.`)
      : setDialog({ kind: 'confirm', title: tr('Disable {name}?', { name: u.name }), body: tr('{name} can no longer log in (password and SSH keys), and everything they are running now is stopped. Their files stay.', { name: u.name }), confirm: tr('Disable'), run: () => lock.mutateAsync({ name: u.name, locked: true }).then(() => fb.setNotice(tr('{name} is disabled.', { name: u.name }))) });
  const onUser = (u: HostUser, x: UserAction) => {
    setPickedUser(u.name);
    if (x === 'details') return;
    if (x === 'edit') return setDialog({ kind: 'user', user: u });
    if (x === 'password') return setDialog({ kind: 'password', user: u.name });
    if (x === 'sudo-on' || x === 'sudo-off') return void fb.run(update.mutateAsync({ name: u.name, sudo: x === 'sudo-on' }), x === 'sudo-on' ? `${u.name} can use sudo (from their next login).` : `${u.name} can no longer use sudo.`);
    if (x === 'lock' || x === 'unlock') return toggleLock(u);
    setDialog({ kind: 'confirm', title: tr('Delete {name}?', { name: u.name }), body: tr('The account {name} is removed. Files it owns outside its home folder stay (owned by UID {uid}).', { name: u.name, uid: u.uid }), confirm: tr('Delete'), option: `Also delete the home folder ${u.home}`, run: (removeHome) => del.mutateAsync({ name: u.name, removeHome, force: true }).then(() => (setPickedUser(null), fb.setNotice(tr('Deleted {name}.', { name: u.name })))) });
  };
  const onGroup = (g: HostGroup, x: GroupAction) => {
    setPickedGroup(g.name);
    if (x === 'members') return;
    if (x === 'add-member') return setDialog({ kind: 'member', group: g });
    setDialog({ kind: 'confirm', title: tr('Delete group {name}?', { name: g.name }), body: tr('{v1}Files owned by the group keep GID {gid}.', { v1: g.members.length ? `${g.members.join(', ')} lose${g.members.length === 1 ? 's' : ''} membership. ` : '', gid: g.gid }), confirm: tr('Delete'), run: () => delGroup.mutateAsync({ name: g.name }).then(() => (setPickedGroup(null), fb.setNotice(tr('Deleted group {name}.', { name: g.name })))) });
  };
  const onAction = (x: AccountAction) => {
    if (x === 'user') return setDialog({ kind: 'user' });
    if (x === 'group') return setDialog({ kind: 'group' });
    if (x === 'sudo') return sudoGroup && setPickedGroup(sudoGroup);
    if (x === 'import') return setDialog({ kind: 'import' });
    if (x === 'sessions') return setDialog({ kind: 'sessions' });
    downloadText(`users-${new Date().toISOString().slice(0, 10)}.csv`, usersCsv(visible), 'text/csv');
    fb.setNotice(tr('Exported {length} users.', { length: visible.length }));
  };
  const startTask = (title: string, p: Promise<HostTask>) => void fb.run(p).then((t) => t && setDialog({ kind: 'task', title, id: t.id }));

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader icon={Users} crumb={tr('Users & Groups')} title={tr('Users & Groups')} subtitle={tr('Manage system users, groups, permissions and sudo access for your {v1} server.', { v1: os ?? 'Linux' })} updatedAt={acc.dataUpdatedAt || undefined} refreshing={fetching} onRefresh={refresh} />
      {(fb.error || fb.notice || acc.error) && (
        <div className="mt-[0.4rem]">
          <FeedbackBar error={fb.error ?? acc.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      {/* The settings list stops above the Sudo / Login cards, which run under it (as in the mockup). */}
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)_24.6rem] lg:grid-rows-[5rem_18.9rem_minmax(0,1fr)_8.6rem] gap-x-[0.75rem] gap-y-[0.75rem]">
        <div className="lg:row-span-3 flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        <AccountsStats a={a} />
        <UsersCard users={users} selected={user?.name ?? null} canManage={canManage} onSelect={setPickedUser} onAdd={() => setDialog({ kind: 'user' })} onAction={onUser} />
        <div className="lg:row-span-3 flex min-h-0 flex-col gap-[0.6rem]">
          <UserDetailsCard u={user} canManage={canManage} onEdit={() => user && setDialog({ kind: 'user', user })} onPassword={() => user && setDialog({ kind: 'password', user: user.name })} onToggle={() => user && toggleLock(user)} />
          <GroupMembersCard groups={groups} users={users} group={group} canManage={canManage} onGroup={setPickedGroup} onAdd={() => { const g = groups.find((x) => x.name === group); if (g) setDialog({ kind: 'member', group: g }); }} onRemove={(u) => group && void fb.run(removeMember.mutateAsync({ group, user: u }), `Removed ${u} from ${group}.`)} />
          <UserActionsCard canManage={canManage} onAction={onAction} />
        </div>
        <GroupsCard groups={groups} selected={group} canManage={canManage} onSelect={setPickedGroup} onAdd={() => setDialog({ kind: 'group' })} onAction={onGroup} />
        <div className="lg:col-span-2 grid min-h-0 grid-cols-1 lg:grid-cols-2 gap-[0.75rem]">
          <SudoConfigCard key={`sudo-${acc.dataUpdatedAt}`} s={a?.sudo} canManage={canManage} busy={busy === 'sudo'} onSave={(v) => void act('sudo', sudo.mutateAsync(v), tr('Sudo settings saved.'))} onInstall={() => startTask('Install sudo', installSudo.mutateAsync())} onEdit={() => setDialog({ kind: 'sudoers' })} />
          <LoginPolicyCard key={`policy-${acc.dataUpdatedAt}`} p={a?.policy} canManage={canManage} busy={busy === 'policy'} onApply={(d) => void act('policy', policy.mutateAsync(d), tr('Login policy applied.'))} />
        </div>
      </div>

      {dialog?.kind === 'user' && <UserDialog user={dialog.user} groups={groups} shells={a?.shells ?? ['/bin/sh']} sudoGroup={sudoGroup} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'password' && <PasswordDialog user={dialog.user} minLength={a?.policy.minLength ?? 8} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'group' && <GroupDialog users={visible} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'member' && <AddMemberDialog group={dialog.group} users={users.filter((u) => visibleUser(u) || dialog.group.members.includes(u.name))} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'sessions' && <SessionsDialog sessions={a?.sessions ?? []} users={users} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportUsersDialog onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'sudoers' && <ConfigFileDialog path={a?.sudo.sudoersPath ?? '/etc/sudoers'} onSaved={(m) => (fb.setNotice(tr('{m} (checked with visudo)', { m })), refresh())} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'task' && <HostTaskDialog title={dialog.title} taskId={dialog.id} onDone={refresh} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} option={dialog.option} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
    </section>
  );
}
