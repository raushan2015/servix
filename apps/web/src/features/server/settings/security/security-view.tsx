// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask, NetPending, SecurityCheck } from '@servix/types';
import { ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { useSetLoginPolicy } from '../accounts/api/actions/use-set-login-policy';
import { FeedbackBar } from '../components/feedback-bar';
import { HostTaskDialog } from '../components/host-task-dialog';
import { SettingsHeader } from '../components/settings-header';
import { SettingsShell } from '../components/settings-shell';
import { TextViewerDialog } from '../components/text-viewer-dialog';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { useKeepNetworkChange } from '../network/api/actions/use-keep-network-change';
import { useRevertNetworkChange } from '../network/api/actions/use-revert-network-change';
import { PendingBar } from '../network/components/pending-bar';
import { useCheckUpdates } from '../packages/api/actions/use-check-updates';
import { useSetSshSettings } from '../remote-access/api/actions/use-set-ssh-settings';
import { useFeedback } from '../use-feedback';
import { useDeleteFirewallRule } from './api/actions/use-delete-firewall-rule';
import { useInstallFirewall } from './api/actions/use-install-firewall';
import { useInstallSecurityUpdates } from './api/actions/use-install-security-updates';
import { useReloadFirewall } from './api/actions/use-reload-firewall';
import { useResetFirewall } from './api/actions/use-reset-firewall';
import { useSetApparmorProfile } from './api/actions/use-set-apparmor-profile';
import { useSetFail2banDefaults } from './api/actions/use-set-fail2ban-defaults';
import { useSetFirewallEnabled } from './api/actions/use-set-firewall-enabled';
import { useSetJail } from './api/actions/use-set-jail';
import { useSetSelinuxMode } from './api/actions/use-set-selinux-mode';
import { useUnbanEverywhere } from './api/actions/use-unban-everywhere';
import { useSecurity } from './api/queries';
import { AuditLogsCard } from './components/audit-logs-card';
import { AddJailDialog } from './components/dialogs/add-jail-dialog';
import { AddRuleDialog } from './components/dialogs/add-rule-dialog';
import { ImportExportDialog } from './components/dialogs/import-export-dialog';
import { IpDialog } from './components/dialogs/ip-dialog';
import { ProfilesDialog } from './components/dialogs/profiles-dialog';
import { Fail2banJailsCard } from './components/fail2ban-jails-card';
import { FirewallCard } from './components/firewall-card';
import { IpAccessCard } from './components/ip-access-card';
import { LoginSecurityCard, type LoginChanges } from './components/login-security-card';
import { MacCard } from './components/mac-card';
import { SecurityAuditCard } from './components/security-audit-card';
import { SecurityStats } from './components/security-stats';
import { SecurityUpdatesCard } from './components/security-updates-card';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'rule' }
  | { kind: 'ip'; tab: 'allowed' | 'blocked' }
  | { kind: 'jail' }
  | { kind: 'jail-conf' }
  | { kind: 'profiles' }
  | { kind: 'raw' }
  | { kind: 'ports' }
  | { kind: 'io' }
  | { kind: 'task'; title: string; id: string }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;
type Busy = 'fw' | 'f2b' | 'mac' | 'login' | 'check' | null;

/** The port this page is served on (kept open when the firewall turns on). */
const pagePort = () => (typeof window === 'undefined' ? null : Number(window.location.port) || (window.location.protocol === 'https:' ? 443 : 80));

/** My Server › Settings › Security (My-server-Settings-Security.png). */
export function SecurityView() {
  const router = useRouter();
  const { activeId, can, api: serverApi, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('security:manage');
  const sec = useSecurity();
  const os = useServerOverview('summary').data?.system.osName.split(' ')[0];
  const s = sec.data;
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<Busy>(null);

  const fwEnabled = useSetFirewallEnabled();
  const delRule = useDeleteFirewallRule();
  const reload = useReloadFirewall();
  const reset = useResetFirewall();
  const installFw = useInstallFirewall();
  const jail = useSetJail();
  const defaults = useSetFail2banDefaults();
  const unban = useUnbanEverywhere();
  const aa = useSetApparmorProfile();
  const se = useSetSelinuxMode();
  const ssh = useSetSshSettings();
  const policy = useSetLoginPolicy();
  const check = useCheckUpdates();
  const installUpdates = useInstallSecurityUpdates();
  const keep = useKeepNetworkChange();
  const revert = useRevertNetworkChange();

  const refresh = () => void invalidate([['server', 'security']]);
  const act = <T,>(b: Busy, p: Promise<T>, done: string | ((r: T) => string)) => {
    setBusy(b);
    return fb.run(p, done).finally(() => setBusy(null));
  };
  const confirmReach = (p: NetPending) => {
    fb.setNotice(tr('{summary} — applied; checking this browser can still reach the server…', { summary: p.summary }));
    void keep(p).then((r) => {
      refresh();
      if (r === 'kept') fb.setNotice(tr('{summary} — applied and kept.', { summary: p.summary }));
      else fb.setError(tr('{summary}: the server could not be reached afterwards, so the change was undone.', { summary: p.summary }));
    });
  };
  const startTask = (title: string, p: Promise<HostTask>) => void fb.run(p).then((t) => t && setDialog({ kind: 'task', title, id: t.id }));
  const toggleFirewall = (on: boolean) => {
    const keepPorts = [pagePort(), ...(s?.ssh?.ports ?? [])].filter((x): x is number => !!x);
    if (on) return void act('fw', fwEnabled.mutateAsync({ enabled: true, keepPorts }), () => '').then((r) => r && 'id' in r && confirmReach(r));
    setDialog({ kind: 'confirm', title: tr('Turn the firewall off?'), body: tr('Every port on this server becomes reachable from the network until it is turned on again.'), confirm: tr('Turn Off'), run: () => fwEnabled.mutateAsync({ enabled: false }).then(() => fb.setNotice(tr('Firewall turned off.'))) });
  };
  const onLogin = (c: LoginChanges) => {
    const jobs: Promise<unknown>[] = [];
    if (Object.keys(c.ssh).length) jobs.push(ssh.mutateAsync(c.ssh));
    if (Object.keys(c.policy).length) jobs.push(policy.mutateAsync(c.policy));
    void act('login', Promise.all(jobs), tr('Login security applied. New logins use it.')).then(refresh);
  };
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const onView = (c: SecurityCheck) => {
    if (c.id === 'ssh' || c.id === 'root') return router.push('/server/settings/remote-access');
    if (c.id === 'password') return router.push('/server/settings/users-groups');
    if (c.id === 'ports') return setDialog({ kind: 'ports' });
    scrollTo(`sec-${c.id}`);
  };
  const portsText = (s?.ports ?? []).map((p) => `${String(p.port).padStart(5)}/${p.protocol}  ${p.public ? 'network ' : 'local   '} ${p.address.padEnd(16)} ${p.process ?? ''}`).join('\n');

  return (
    <SettingsShell
      header={<SettingsHeader icon={ShieldCheck} crumb={tr('Security')} title={tr('Security Settings')} subtitle={tr('Manage firewall, login security, fail2ban, AppArmor and other security settings for your {v1} server.', { v1: os ?? 'Linux' })} updatedAt={sec.dataUpdatedAt || undefined} refreshing={sec.isFetching} onRefresh={refresh} />}
    >
      <div key={activeId}>
      <div className="relative shrink-0">
        <SecurityStats s={s} />
        {(s?.pending || fb.error || fb.notice || sec.error) && (
          <div className="absolute inset-x-0 top-full z-20 mt-[0.35rem] flex flex-col gap-[0.3rem] shadow-lg shadow-black/50">
            {s?.pending && (
              <PendingBar
                p={s.pending}
                busy={false}
                onKeep={() =>
                  void fb.run(
                    serverApi('/server/network/confirm', {
                      method: 'POST',
                      body: JSON.stringify({ id: s.pending!.id }),
                      targetResource: s.pending!.id,
                      remoteActionLabel: 'Confirm firewall change',
                    }).then(refresh),
                    'Change kept.',
                  )
                }
                onUndo={() => void fb.run(revert.mutateAsync({ id: s.pending!.id }).then(refresh), 'Change undone.')}
              />
            )}
            {(fb.error || fb.notice || sec.error) && <FeedbackBar error={fb.error ?? sec.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />}
          </div>
        )}
      </div>
      <div className="mt-[0.75rem] grid min-h-0 flex-1 lg:grid-rows-[16.4rem_17.4rem_minmax(0,1fr)] gap-y-[0.75rem]">
        {/* Each row splits its width differently in the mockup. */}
        <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[44.8rem_minmax(0,1fr)] gap-[0.75rem]">
        <div id="sec-firewall" className="flex min-h-0 flex-col [&>section]:flex-1">
          <FirewallCard
            f={s?.firewall}
            canManage={canManage}
            busy={busy === 'fw'}
            onToggle={toggleFirewall}
            onAdd={() => setDialog({ kind: 'rule' })}
            onDelete={(r) => setDialog({ kind: 'confirm', title: tr('Delete this {action} rule?', { action: r.action }), body: tr('{action} {v2} {v3}{v4}. If this page loses its connection, the rule comes back after two minutes.', { action: r.action, v2: r.direction === 'in' ? 'incoming' : 'outgoing', v3: r.port ? `port ${r.port}` : 'all ports', v4: r.source ? ` for ${r.source}` : '' }), confirm: tr('Delete'), run: () => delRule.mutateAsync({ id: r.id }).then(confirmReach) })}
            onReset={() => setDialog({ kind: 'confirm', title: tr('Reset the firewall?'), body: tr('Every ufw rule is deleted and the firewall turns off. It is undone after two minutes unless this page can still reach the server.'), confirm: tr('Reset'), run: () => reset.mutateAsync().then(confirmReach) })}
            onReload={() => void act('fw', reload.mutateAsync(), tr('Firewall rules reloaded.'))}
            onInstall={() => startTask('Install firewall', installFw.mutateAsync())}
            onRaw={() => setDialog({ kind: 'raw' })}
          />
        </div>
        <div id="sec-fail2ban" className="flex min-h-0 flex-col [&>section]:flex-1">
          <Fail2banJailsCard
            key={`f2b-${sec.dataUpdatedAt}`}
            f={s?.fail2ban}
            canManage={canManage}
            busy={busy === 'f2b'}
            onJail={(j, on) => void act('f2b', jail.mutateAsync({ jail: j, enabled: on }), tr('The {j} jail is {v2}.', { j, v2: on ? 'on' : 'off' }))}
            onUnban={(ip) => void fb.run(unban.mutateAsync({ ip }), `Unbanned ${ip}.`)}
            onDefaults={(v) => void act('f2b', defaults.mutateAsync(v), tr('Fail2ban defaults saved.'))}
            onAddJail={() => setDialog({ kind: 'jail' })}
            onEdit={() => setDialog({ kind: 'jail-conf' })}
            onLogs={() => router.push('/server/settings/logs?q=fail2ban')}
            onInstall={() =>
              startTask(
                'Install Fail2ban',
                serverApi<HostTask>('/server/remote-access/fail2ban/install', {
                  method: 'POST',
                  body: '{}',
                  requiresStepUp: true,
                  targetResource: 'fail2ban',
                  remoteActionLabel: 'Install Fail2ban',
                }),
              )
            }
          />
        </div>
        </div>
        <div className="grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[27rem_20.9rem_minmax(0,1fr)] gap-[0.75rem]">
        <div id="sec-mac" className="flex min-h-0 flex-col [&>section]:flex-1">
          <MacCard m={s?.mac} canManage={canManage} busy={busy === 'mac'} onMode={(p, mode) => void act('mac', aa.mutateAsync({ name: p.name, mode }), `${p.name}: ${mode}.`)} onSelinux={(mode) => void act('mac', se.mutateAsync({ mode }), tr('SELinux is {mode}.', { mode }))} onAll={() => setDialog({ kind: 'profiles' })} />
        </div>
        <LoginSecurityCard key={`login-${sec.dataUpdatedAt}`} ssh={s?.ssh} policy={s?.policy} canManage={canManage} busy={busy === 'login'} onApply={onLogin} />
        <SecurityAuditCard checks={s?.checks ?? []} onView={onView} />
        </div>
        <div className="grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[30rem_16.1rem_minmax(0,1fr)] gap-[0.75rem]">
          <IpAccessCard rules={s?.firewall.rules ?? []} bans={s?.fail2ban.banned ?? []} now={sec.dataUpdatedAt || 0} canManage={canManage} onAdd={(tab) => setDialog({ kind: 'ip', tab })} onRemoveRule={(r) => void fb.run(delRule.mutateAsync({ id: r.id }).then(confirmReach))} onUnban={(ip) => void fb.run(unban.mutateAsync({ ip }), `Unbanned ${ip}.`)} onImportExport={() => setDialog({ kind: 'io' })} />
          <div id="sec-updates" className="flex min-h-0 flex-col [&>section]:flex-1">
            <SecurityUpdatesCard u={s?.securityUpdates} canManage={canManage} checking={busy === 'check'} onCheck={() => void act('check', check.mutateAsync(), (u) => `${u.security ?? u.available ?? 0} updates found.`).then(refresh)} onInstall={() => startTask('Install security updates', installUpdates.mutateAsync())} />
          </div>
          <AuditLogsCard onFull={(c) => router.push(`/server/settings/logs?q=${c === 'auth' ? 'sshd' : c}`)} />
        </div>
      </div>

      {dialog?.kind === 'rule' && s && <AddRuleDialog f={s.firewall} onAdded={confirmReach} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'ip' && <IpDialog start={dialog.tab} firewall={!!s?.firewall.manageable} fail2ban={!!s?.fail2ban.running} onPending={confirmReach} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'jail' && <AddJailDialog available={s?.fail2ban.available ?? []} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'jail-conf' && <ConfigFileDialog path="/etc/fail2ban/jail.local" onSaved={(m) => fb.setNotice(tr('{m} Reload Fail2ban to use it.', { m }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'profiles' && <ProfilesDialog profiles={s?.mac.profiles ?? []} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'raw' && <TextViewerDialog title={tr('{v1} rules', { v1: s?.firewall.backend ?? 'Firewall' })} subtitle={tr('Read-only: written by other tools')} text={s?.firewall.raw ?? ''} fileName="firewall-rules.txt" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'ports' && <TextViewerDialog title={tr('Open ports')} subtitle={tr('Everything listening on this server')} text={portsText} fileName="open-ports.txt" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'io' && <ImportExportDialog rules={s?.firewall.rules ?? []} bans={s?.fail2ban.banned ?? []} fail2ban={!!s?.fail2ban.running} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'task' && <HostTaskDialog title={dialog.title} taskId={dialog.id} onDone={refresh} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
      </div>
    </SettingsShell>
  );
}
