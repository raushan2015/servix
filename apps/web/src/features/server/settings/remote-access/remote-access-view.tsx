// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask, SshAuthorizedKey, SshSession, SshUser } from '@servix/types';
import { Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { HostTaskDialog } from '../components/host-task-dialog';
import { SettingsHeader } from '../components/settings-header';
import { SettingsShell } from '../components/settings-shell';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { useNetworkOverview } from '../network/api/queries';
import { useFeedback } from '../use-feedback';
import { useInstallFail2ban } from './api/actions/use-install-fail2ban';
import { useInstallSsh } from './api/actions/use-install-ssh';
import { useRemoveSshIpRule } from './api/actions/use-remove-ssh-ip-rule';
import { useRemoveSshKey } from './api/actions/use-remove-ssh-key';
import { useResetSshConfig } from './api/actions/use-reset-ssh-config';
import { useSetFail2ban } from './api/actions/use-set-fail2ban';
import { useSetSftp } from './api/actions/use-set-sftp';
import { useSetSftpUser } from './api/actions/use-set-sftp-user';
import { useSetSshSettings } from './api/actions/use-set-ssh-settings';
import { useSetSshUserAccess } from './api/actions/use-set-ssh-user-access';
import { useSshService } from './api/actions/use-ssh-service';
import { useTerminateSshSession } from './api/actions/use-terminate-ssh-session';
import { useTestSshConnection } from './api/actions/use-test-ssh-connection';
import { useUnbanIp } from './api/actions/use-unban-ip';
import { useRemoteAccess } from './api/queries';
import { AuthSettingsCard, type AuthDraft } from './components/auth-settings-card';
import { AuthorizedKeysCard } from './components/authorized-keys-card';
import { ConnectionInfoCard } from './components/connection-info-card';
import { AddIpDialog } from './components/dialogs/add-ip-dialog';
import { AddKeyDialog } from './components/dialogs/add-key-dialog';
import { AllowUserDialog } from './components/dialogs/allow-user-dialog';
import { Fail2banReportDialog } from './components/dialogs/fail2ban-report-dialog';
import { ViewSshdConfigDialog } from './components/dialogs/view-sshd-config-dialog';
import { Fail2banCard } from './components/fail2ban-card';
import { IpRulesCard, type IpList } from './components/ip-rules-card';
import { RaStats } from './components/ra-stats';
import { SessionsCard } from './components/sessions-card';
import { SftpCard } from './components/sftp-card';
import { SshConfigFileCard } from './components/ssh-config-file-card';
import type { SshUserAction } from './components/ssh-user-row-menu';
import { SshServiceCard } from './components/ssh-service-card';
import { SshUsersCard } from './components/ssh-users-card';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'key'; user?: string }
  | { kind: 'ip'; list: IpList }
  | { kind: 'user' }
  | { kind: 'task'; title: string; id: string }
  | { kind: 'f2b' }
  | { kind: 'view' }
  | { kind: 'edit' }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

type Busy = 'service' | 'auth' | 'sftp' | 'f2b' | 'test' | null;

/** My Server › Settings › Remote Access (My-server-Settings-Remote-Access.png). */
export function RemoteAccessView() {
  const router = useRouter();
  const { activeId, can, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('security:manage');
  const ra = useRemoteAccess();
  const net = useNetworkOverview();
  const os = useServerOverview('summary').data?.system.osName.split(' ')[0];
  const o = ra.data;
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const service = useSshService();
  const settings = useSetSshSettings();
  const installSsh = useInstallSsh();
  const reset = useResetSshConfig();
  const removeKey = useRemoveSshKey();
  const terminate = useTerminateSshSession();
  const access = useSetSshUserAccess();
  const sftp = useSetSftp();
  const sftpUser = useSetSftpUser();
  const removeIp = useRemoveSshIpRule();
  const test = useTestSshConnection();
  const f2b = useSetFail2ban();
  const unban = useUnbanIp();
  const installF2b = useInstallFail2ban();

  const act = <T,>(b: Busy, p: Promise<T>, done: string | ((r: T) => string)) => {
    setBusy(b);
    return fb.run(p, done).finally(() => setBusy(null));
  };
  const startTask = (title: string, p: Promise<HostTask>) => void fb.run(p).then((t) => t && setDialog({ kind: 'task', title, id: t.id }));
  const addresses = (net.data?.interfaces ?? []).filter((i) => !i.managedBy).flatMap((i) => [...i.ipv4, ...i.ipv6.filter((a) => a.scope === 'global')].map((a) => a.address));
  const users = o?.users ?? [];
  const refresh = () => void invalidate([['server', 'remote-access']]);

  const onService = (a: 'start' | 'stop' | 'restart' | 'enable' | 'disable') => {
    if (a === 'stop' || a === 'disable') return setDialog({ kind: 'confirm', title: a === 'stop' ? tr('Stop the SSH service?') : tr('Turn SSH off?'), body: tr('New SSH and SFTP logins are refused{v1}. People already logged in stay connected. This page keeps working.', { v1: a === 'disable' ? ' and SSH stays off after a restart' : ' until it is started again' }), confirm: a === 'stop' ? tr('Stop') : tr('Turn Off'), run: () => service.mutateAsync({ action: a }).then(() => fb.setNotice(a === 'stop' ? tr('SSH service stopped.') : tr('SSH turned off.'))) });
    void act('service', service.mutateAsync({ action: a }), a === 'restart' ? tr('SSH service restarted.') : a === 'start' ? tr('SSH service started.') : tr('SSH turned on (and starts at boot).'));
  };
  const onSave = (v: { port?: number; listenAddress?: string }) => void act('service', settings.mutateAsync(v), v.port ? tr('SSH now listens on port {port}. Connect with -p {port2}.', { port: v.port, port2: v.port }) : tr('Listen address saved.'));
  const onAuth = (d: Partial<AuthDraft>) => {
    const { usePam, ...rest } = d;
    void act('auth', settings.mutateAsync({ ...rest, ...(usePam != null ? { usePam } : {}) }), tr('Authentication settings applied. New logins use them.'));
  };
  const onUser = (u: SshUser, a: SshUserAction) => {
    if (a === 'key') return setDialog({ kind: 'key', user: u.name });
    if (a === 'allow') return void fb.run(access.mutateAsync({ user: u.name, allow: true }), `${u.name} can log in over SSH.`);
    if (a === 'deny') return setDialog({ kind: 'confirm', title: tr('Deny SSH for {name}?', { name: u.name }), body: tr('{name} can no longer log in over SSH or SFTP. Sessions already open stay open (end them under Active SSH Sessions).', { name: u.name }), confirm: tr('Deny'), run: () => access.mutateAsync({ user: u.name, allow: false }).then(() => fb.setNotice(tr('{name} can no longer log in over SSH.', { name: u.name }))) });
    void fb.run(sftpUser.mutateAsync({ user: u.name, on: a === 'sftp-on' }), a === 'sftp-on' ? `${u.name} is now limited to SFTP.` : `${u.name} has normal SSH access again.`);
  };
  const onTerminate = (s: SshSession) => setDialog({ kind: 'confirm', title: tr("Terminate {user}'s session?", { user: s.user }), body: tr('The SSH connection from {v1} is closed immediately; unsaved work in it is lost.', { v1: s.ip ?? 'this client' }), confirm: tr('Terminate'), run: () => terminate.mutateAsync({ pid: s.pid }).then(() => fb.setNotice(tr("Ended {user}'s SSH session.", { user: s.user }))) });
  const onRemoveKey = (k: SshAuthorizedKey) => setDialog({ kind: 'confirm', title: tr("Remove {user}'s {label} key?", { user: k.user, label: k.label }), body: tr('{fingerprint}{v2} can no longer be used to log in as {user}.', { fingerprint: k.fingerprint, v2: k.comment ? ` (${k.comment})` : '', user: k.user }), confirm: tr('Remove'), run: () => removeKey.mutateAsync({ user: k.user, fingerprint: k.fingerprint }).then(() => fb.setNotice(tr("Removed {user}'s key.", { user: k.user }))) });

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Settings}
          crumb={tr('Remote Access')}
          title={tr('Remote Access')}
          subtitle={tr('Manage SSH, SFTP and remote connection settings for your {v1} server.', { v1: os ?? 'Linux' })}
          updatedAt={ra.dataUpdatedAt || undefined}
          refreshing={ra.isFetching}
          onRefresh={refresh}
        />
      }
    >
      <div key={activeId}>
      {/* Feedback floats over the cards: this page has no spare height to push down. */}
      <div className="relative shrink-0">
        <RaStats o={o} />
        {(fb.error || fb.notice || ra.error) && (
          <div className="absolute inset-x-0 top-full z-20 mt-[0.35rem] shadow-lg shadow-black/50">
            <FeedbackBar error={fb.error ?? ra.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
          </div>
        )}
      </div>
      {/* Top: SSH Service | Authentication | Connection Information (runs down); Authorized Keys | SSH Users (wraps under Connection Information). */}
      <div className="mt-[0.75rem] grid shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[28.6rem_21.3rem_minmax(0,1fr)] lg:grid-rows-[15.3rem_3.4rem_7.8rem] gap-x-[0.75rem] gap-y-[0.6rem]">
        <SshServiceCard key={`svc-${o?.config?.ports.join()}`} s={o?.status} c={o?.config} addresses={addresses} canManage={canManage} busy={busy === 'service'} onService={onService} onSave={onSave} onInstall={() => startTask('Install OpenSSH server', installSsh.mutateAsync())} onLogs={() => router.push('/server/settings/logs?q=sshd')} />
        <AuthSettingsCard key={`auth-${ra.dataUpdatedAt}`} c={o?.config} canManage={canManage} busy={busy === 'auth'} onApply={onAuth} />
        <ConnectionInfoCard c={o?.connection} testing={busy === 'test'} onTest={() => void act('test', test.mutateAsync(), (r) => (r.ok ? `SSH answers on ${r.target} in ${r.ms} ms: ${r.banner}` : `SSH did not answer on ${r.target}: ${r.error}`))} />
        <AuthorizedKeysCard keys={o?.keys ?? []} canManage={canManage} onAdd={() => setDialog({ kind: 'key' })} onRemove={onRemoveKey} />
        <SshUsersCard users={users} canManage={canManage} headerWidth="21.3rem" onAdd={() => setDialog({ kind: 'user' })} onAction={onUser} />
      </div>
      {/* Bottom: Active Sessions | SFTP | Fail2ban; Allowed/Blocked IPs | SSH Configuration File. */}
      <div className="mt-[0.8rem] grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[29.4rem_19.4rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_3.3rem_3.6rem] gap-x-[0.75rem] gap-y-[0.5rem]">
        <SessionsCard sessions={o?.sessions ?? []} now={ra.dataUpdatedAt || 0} canManage={canManage} refreshing={ra.isFetching} onRefresh={refresh} onTerminate={onTerminate} />
        <SftpCard key={`sftp-${ra.dataUpdatedAt}`} s={o?.sftp} canManage={canManage} busy={busy === 'sftp'} onApply={(v) => void act('sftp', sftp.mutateAsync(v), tr('SFTP settings applied.'))} />
        <Fail2banCard key={`f2b-${ra.dataUpdatedAt}`} f={o?.fail2ban} canManage={canManage} busy={busy === 'f2b'} onSave={(v) => void act('f2b', f2b.mutateAsync(v), (r) => (r.jailEnabled ? `Fail2ban protects SSH: ${r.maxRetry} tries in ${r.findTime} min → banned ${r.banTime} min.` : 'Fail2ban SSH protection turned off.'))} onInstall={() => startTask('Install Fail2ban', installF2b.mutateAsync())} onStatus={() => setDialog({ kind: 'f2b' })} />
        <IpRulesCard
          allowed={o?.allowed ?? []}
          blocked={o?.blocked ?? []}
          banned={o?.fail2ban.banned ?? []}
          canManage={canManage}
          onAdd={(list) => setDialog({ kind: 'ip', list })}
          onRemove={(list, r) => void fb.run(removeIp.mutateAsync({ list, address: r.address }), `Removed ${r.address}.`)}
          onUnban={(ip) => void fb.run(unban.mutateAsync({ ip }), `Unbanned ${ip}.`)}
        />
        <SshConfigFileCard
          path={o?.status.configPath ?? '/etc/ssh/sshd_config'}
          canManage={canManage}
          hasDefault={!!o?.status.hasDefault}
          onView={() => setDialog({ kind: 'view' })}
          onEdit={() => setDialog({ kind: 'edit' })}
          onReset={() => setDialog({ kind: 'confirm', title: tr('Reset sshd_config?'), body: tr('sshd_config goes back to the version from before Servix first changed it (or the distribution default). Port, authentication, SFTP and IP settings made here are undone.'), confirm: tr('Reset'), run: () => reset.mutateAsync().then(() => fb.setNotice(tr('sshd_config reset and SSH restarted.'))) })}
        />
      </div>

      {dialog?.kind === 'key' && <AddKeyDialog users={users} defaultUser={dialog.user} onAdded={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'ip' && <AddIpDialog list={dialog.list} myIp={o?.connection.ip ?? null} onAdded={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'user' && <AllowUserDialog users={users} onSubmit={(user, mode) => (mode === 'sftp' ? sftpUser.mutateAsync({ user, on: true }) : access.mutateAsync({ user, allow: true })).then(() => fb.setNotice(mode === 'sftp' ? tr('{user} can use SFTP only.', { user }) : tr('{user} can log in over SSH.', { user })))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'task' && <HostTaskDialog title={dialog.title} taskId={dialog.id} onDone={refresh} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'f2b' && <Fail2banReportDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'view' && <ViewSshdConfigDialog path={o?.status.configPath ?? '/etc/ssh/sshd_config'} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <ConfigFileDialog path={o?.status.configPath ?? '/etc/ssh/sshd_config'} onSaved={(m) => (fb.setNotice(tr('{m} Restart SSH to use it.', { m })), refresh())} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
      </div>
    </SettingsShell>
  );
}
