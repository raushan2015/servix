// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NtpServer } from '@servix/types';
import { Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { useRebootServer } from '../boot/api/actions/use-reboot-server';
import { useRemoveKernel } from '../boot/api/actions/use-remove-kernel';
import { useSetDefaultKernel } from '../boot/api/actions/use-set-default-kernel';
import { useBootSummary } from '../boot/api/queries';
import { InstallKernelDialog } from '../boot/components/dialogs/install-kernel-dialog';
import { FeedbackBar } from '../components/feedback-bar';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { ConfigDirDialog } from '../config-files/components/config-dir-dialog';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { UpdateSystemDialog } from '../packages/components/update-system-dialog';
import { downloadText } from '../settings-format';
import { useSetNtpEnabled } from '../time/api/actions/use-set-ntp-enabled';
import { useSetNtpServers } from '../time/api/actions/use-set-ntp-servers';
import { useSetTimeZone } from '../time/api/actions/use-set-time-zone';
import { useSyncTime } from '../time/api/actions/use-sync-time';
import { useTimeSettings, useTimeZones } from '../time/api/queries';
import { useFeedback } from '../use-feedback';
import { useSetConsoleFont } from './api/actions/use-set-console-font';
import { useSetDomain } from './api/actions/use-set-domain';
import { useSetHostname } from './api/actions/use-set-hostname';
import { useSetKeyboard } from './api/actions/use-set-keyboard';
import { useSetLocale } from './api/actions/use-set-locale';
import { useSetPrompt } from './api/actions/use-set-prompt';
import { useSetUtf8 } from './api/actions/use-set-utf8';
import { useShutdownServer } from './api/actions/use-shutdown-server';
import { useEnvironment, useLocaleSettings, useSystemInfo } from './api/queries';
import { ConfigFilesHeader, ConfigFilesTiles, type SystemFileTile } from './components/config-files-bar';
import { EnvironmentDialog } from './components/dialogs/environment-dialog';
import { EnvironmentCard } from './components/environment-card';
import { HostnameCard } from './components/hostname-card';
import { KernelManagementCard } from './components/kernel-management-card';
import { LocaleCard, type LocaleField } from './components/locale-card';
import { OsCard } from './components/os-card';
import { SystemActionsCard, type SystemAction } from './components/system-actions-card';
import { SystemInfoCard } from './components/system-info-card';
import { TimeDateCard } from './components/time-date-card';
import { t } from '@/lib/i18n';

type Dialog =
  | { kind: 'env'; tab: 'file' | 'login' }
  | { kind: 'file'; path: string }
  | { kind: 'dir'; path: string }
  | { kind: 'update' }
  | { kind: 'install' }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

type Busy = 'hostname' | 'domain' | 'prompt' | 'sync' | 'zone' | 'ntp' | 'servers' | LocaleField | SystemAction | 'kernel' | null;

/** My Server › Settings › System (My-server-Settings-System.png). */
export function SystemView() {
  const router = useRouter();
  const { activeId, can, api: serverApi, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('system:config');
  const canPower = localManage && can('system:power');
  const info = useSystemInfo();
  const time = useTimeSettings();
  const zones = useTimeZones();
  const locale = useLocaleSettings();
  const env = useEnvironment(canManage);
  const boot = useBootSummary();
  const fetching = info.isFetching || time.isFetching || locale.isFetching || boot.isFetching;
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [kernel, setKernel] = useState<string | null>(null);
  const hostnameRef = useRef<HTMLInputElement>(null);

  const setHostname = useSetHostname();
  const setDomain = useSetDomain();
  const setPrompt = useSetPrompt();
  const shutdown = useShutdownServer();
  const reboot = useRebootServer();
  const setLocale = useSetLocale();
  const setUtf8 = useSetUtf8();
  const setKeyboard = useSetKeyboard();
  const setFont = useSetConsoleFont();
  const setZone = useSetTimeZone();
  const setNtp = useSetNtpEnabled();
  const setServers = useSetNtpServers();
  const sync = useSyncTime();
  const setDefault = useSetDefaultKernel();
  const removeKernel = useRemoveKernel();

  const s = info.data;
  const selectedKernel = kernel ?? boot.data?.kernels.find((k) => k.running)?.version ?? null;
  const act = <T,>(b: Busy, p: Promise<T>, done: string) => {
    setBusy(b);
    return fb.run(p, done).finally(() => setBusy(null));
  };
  const editHostname = () => {
    hostnameRef.current?.focus();
    hostnameRef.current?.select();
  };
  const onAction = (a: SystemAction) => {
    if (a === 'hostname') return editHostname();
    if (a === 'logs') return router.push('/server/settings/logs');
    if (a === 'update') return setDialog({ kind: 'update' });
    if (a === 'reboot') {
      if (!canPower) return fb.setError(t('Power management permission is required to reboot this server.'));
      return setDialog({ kind: 'confirm', title: t('Reboot the server?'), body: t('Containers, VMs and this app stop until the server is back (usually a minute or two).'), confirm: t('Reboot'), run: () => reboot.mutateAsync({ mode: 'normal' }).then(() => fb.setNotice(t('The server is restarting. This page reconnects when it is back.'))) });
    }
    if (a === 'shutdown') {
      if (!canPower) return fb.setError(t('Power management permission is required to shut down this server.'));
      return setDialog({ kind: 'confirm', title: t('Shut down the server?'), body: t('The server powers off. It stays off until someone turns it on (or wakes it on LAN) — this page cannot bring it back.'), confirm: t('Shut Down'), run: () => shutdown.mutateAsync().then(() => fb.setNotice(t('The server is shutting down — this server will appear Offline until powered back on.'))) });
    }
    void act(
      'report',
      serverApi<{ text: string; name: string }>('/server/system/report').then((r) => downloadText(r.name, r.text)),
      t('System report downloaded.'),
    );
  };
  const onLocale = (f: LocaleField, v: string | boolean) => {
    if (f === 'utf8') return void act(f, setUtf8.mutateAsync({ on: v as boolean }), t('UTF-8 {v1} — new logins use it.', { v1: v ? 'enabled' : 'disabled' }));
    if (f === 'keyboard') return void act(f, setKeyboard.mutateAsync({ layout: v as string }), t('Keyboard layout saved.'));
    if (f === 'font') return void act(f, setFont.mutateAsync({ font: v as string }), t('Console font saved.'));
    if (f === 'language') return void act(f, setLocale.mutateAsync({ language: v as string }), t('System language saved — new logins use it.'));
    void act(f, setLocale.mutateAsync({ lang: v as string }), t('Locale set to {v1} — new logins use it.', { v1: String(v) }));
  };
  const files: SystemFileTile[] = [
    { path: '/etc/hostname', label: '/etc/hostname', hint: t('Server hostname') },
    { path: '/etc/hosts', label: '/etc/hosts', hint: t('Host name resolution') },
    { path: '/etc/timezone', label: '/etc/timezone', hint: t('Timezone configuration') },
    { path: locale.data?.configPath ?? '/etc/locale.conf', label: locale.data?.configPath ?? '/etc/locale.conf', hint: t('Locale configuration') },
    { path: '/etc/default', label: '/etc/default/', hint: t('Default settings') },
    { path: '/etc/environment', label: '/etc/environment', hint: t('Environment variables') },
  ];
  const refreshAll = () => {
    void invalidate([['server', 'system'], ['server', 'time'], ['server', 'boot']]);
  };

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader icon={Settings} crumb={t('System')} title={t('System Settings')} subtitle={t("Manage your server's basic system configuration, operating system, time, locale and environment settings.")} updatedAt={info.dataUpdatedAt || undefined} refreshing={fetching} onRefresh={refreshAll} />
      {(fb.error || fb.notice || info.error) && (
        <div className="mt-[0.4rem]">
          <FeedbackBar error={fb.error ?? info.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      {/* Layout of My-server-Settings-System.png: the settings list and the first column stop above the
          "System Configuration Files" title; the other columns run down to its tile row. */}
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_22rem_22.6rem_minmax(0,1fr)] lg:grid-rows-[12.75rem_15.25rem_minmax(0,1fr)_2.55rem_2.95rem] gap-x-[0.8rem] gap-y-[0.7rem]">
        <div className="lg:row-span-3 flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        <div className="lg:col-span-3 grid min-h-0 grid-cols-1 lg:grid-cols-[40rem_minmax(0,1fr)] gap-[0.8rem]">
          <SystemInfoCard s={s} canManage={canManage} onEditHostname={editHostname} />
          <SystemActionsCard canManage={canManage} busy={busy as SystemAction | null} onAction={onAction} />
        </div>
        <div className="lg:col-start-2 lg:row-start-2 min-h-0">
          <HostnameCard
            hostname={s?.hostname ?? ''}
            domain={s?.domain ?? ''}
            prompt={s?.promptHostname ?? true}
            canManage={canManage}
            busy={busy === 'hostname' || busy === 'domain' || busy === 'prompt' ? busy : null}
            inputRef={hostnameRef}
            onHostname={(v) => void act('hostname', setHostname.mutateAsync({ hostname: v }), t('The server is now called {v}.', { v }))}
            onDomain={(v) => void act('domain', setDomain.mutateAsync({ domain: v }), v ? t('Domain set to {v}.', { v }) : t('Domain removed.'))}
            onPrompt={(v) => void act('prompt', setPrompt.mutateAsync({ show: v }), t('New shells {v1} the hostname.', { v1: v ? 'show' : 'hide' }))}
          />
        </div>
        <div className="lg:col-start-2 lg:row-start-3 min-h-0">
          <OsCard s={s} />
        </div>
        <div className="lg:col-start-3 lg:row-span-3 lg:row-start-2 flex min-h-0 flex-col gap-[0.65rem]">
          <div className="h-[20.1rem] shrink-0">
            <TimeDateCard
              t={time.data}
              readAt={time.dataUpdatedAt}
              zones={zones.data ?? []}
              canManage={canManage}
              busy={busy === 'sync' || busy === 'zone' || busy === 'ntp' || busy === 'servers' ? busy : null}
              onSync={() => void act('sync', sync.mutateAsync(), t('Clock synchronization started.'))}
              onZone={(z) => void act('zone', setZone.mutateAsync({ timeZone: z }), t('Time zone set to {z}.', { z }))}
              onNtp={(on) => void act('ntp', setNtp.mutateAsync({ enabled: on }), t('NTP synchronization {v1}.', { v1: on ? 'enabled' : 'disabled' }))}
              onServers={(list: NtpServer[]) => void act('servers', setServers.mutateAsync({ servers: list }), t('NTP servers saved.'))}
            />
          </div>
          <KernelManagementCard
            s={boot.data}
            selected={selectedKernel}
            canManage={canManage}
            busy={busy === 'kernel'}
            onSelect={setKernel}
            onInstall={() => setDialog({ kind: 'install' })}
            onDefault={() => {
              const k = boot.data?.kernels.find((x) => x.version === selectedKernel);
              if (k?.entryId) void act('kernel', setDefault.mutateAsync({ entryId: k.entryId }), t('{version} boots by default from now on.', { version: k.version }));
            }}
            onRemove={() => selectedKernel && setDialog({ kind: 'confirm', title: t('Remove kernel {selectedKernel}?', { selectedKernel }), body: t('Its package is removed with {packageManager}.', { packageManager: boot.data?.packageManager }), confirm: t('Remove Kernel'), run: () => removeKernel.mutateAsync({ version: selectedKernel }).then(() => fb.setNotice(t('Removed {selectedKernel}.', { selectedKernel }))) })}
          />
        </div>
        <div className="lg:col-start-4 lg:row-span-3 lg:row-start-2 flex min-h-0 flex-col gap-[0.65rem]">
          <div className="h-[20.1rem] shrink-0">
            <LocaleCard l={locale.data} canManage={canManage} busy={busy === 'language' || busy === 'lang' || busy === 'keyboard' || busy === 'font' || busy === 'utf8' ? busy : null} onApply={onLocale} />
          </div>
          <EnvironmentCard login={env.data?.login} canManage={canManage} error={env.error?.message} onEdit={() => setDialog({ kind: 'env', tab: 'file' })} onViewAll={() => setDialog({ kind: 'env', tab: 'login' })} />
        </div>
        <div className="lg:col-span-2 lg:row-start-4 min-h-0">
          <ConfigFilesHeader canManage={canManage} />
        </div>
        <div className="lg:col-span-4 lg:row-start-5 -mt-[0.7rem] min-h-0">
          <ConfigFilesTiles files={files} canManage={canManage} onOpen={(f) => setDialog(f.path === '/etc/default' ? { kind: 'dir', path: f.path } : { kind: 'file', path: f.path })} />
        </div>
      </div>

      {dialog?.kind === 'env' && env.data && <EnvironmentDialog file={env.data.file} login={env.data.login} initialTab={dialog.tab} onSaved={() => fb.setNotice('/etc/environment saved — new logins use it.')} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'file' && <ConfigFileDialog path={dialog.path} onSaved={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'dir' && <ConfigDirDialog path={dialog.path} onPath={(p) => setDialog({ kind: 'dir', path: p })} onFile={(p) => setDialog({ kind: 'file', path: p })} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'update' && <UpdateSystemDialog updates={s?.updates} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'install' && <InstallKernelDialog packageManager={boot.data?.packageManager ?? null} onDone={(p) => fb.setNotice(t('Installed {p}. Reboot to use it.', { p }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
    </section>
  );
}
