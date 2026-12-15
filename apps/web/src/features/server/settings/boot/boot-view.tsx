// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootKernel, BootOrderEntry } from '@servix/types';
import { Power } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '@/features/server/settings/components/feedback-bar';
import { SettingsHeader } from '@/features/server/settings/components/settings-header';
import { SettingsShell } from '@/features/server/settings/components/settings-shell';
import { TextViewerDialog } from '@/features/server/settings/components/text-viewer-dialog';
import { useFeedback } from '@/features/server/settings/use-feedback';
import { useBootEntryAction } from './api/actions/use-boot-entry-action';
import { useKernelModule } from './api/actions/use-kernel-module';
import { useRebootServer } from './api/actions/use-reboot-server';
import { useRegenerateInitramfs } from './api/actions/use-regenerate-initramfs';
import { useRemoveKernel } from './api/actions/use-remove-kernel';
import { useResetBootloader } from './api/actions/use-reset-bootloader';
import { useSaveBootloader } from './api/actions/use-save-bootloader';
import { useSetBootOrder } from './api/actions/use-set-boot-order';
import { useSetDefaultKernel } from './api/actions/use-set-default-kernel';
import { useSetKernelParams } from './api/actions/use-set-kernel-params';
import { useUpdateBootloader } from './api/actions/use-update-bootloader';
import { useBootloader, useBootLog, useBootOrder, useBootSummary, useKernelConfig, useKernelInfo } from './api/queries';
import { BootLogsCard } from './components/boot-logs-card';
import { BootOrderCard, type BootEntryAction } from './components/boot-order-card';
import { BootStats } from './components/boot-stats';
import { BootloaderCard } from './components/bootloader-card';
import { AdvancedBootDialog } from './components/dialogs/advanced-boot-dialog';
import { EditBootloaderDialog } from './components/dialogs/edit-bootloader-dialog';
import { InstallKernelDialog } from './components/dialogs/install-kernel-dialog';
import { ModuleActionDialog } from './components/dialogs/module-action-dialog';
import { ModulesDialog } from './components/dialogs/modules-dialog';
import { InitramfsCard } from './components/initramfs-card';
import { InstalledKernelsCard } from './components/installed-kernels-card';
import { KernelInfoCard } from './components/kernel-info-card';
import { KernelModulesCard } from './components/kernel-modules-card';
import { KernelParamsCard } from './components/kernel-params-card';
import type { KernelAction } from './components/kernel-row-menu';
import { RecoveryCard } from './components/recovery-card';
import { t } from '@/lib/i18n';

type Dialog =
  | { kind: 'install' }
  | { kind: 'edit' }
  | { kind: 'modules' }
  | { kind: 'module'; name?: string }
  | { kind: 'advanced' }
  | { kind: 'config'; version: string }
  | { kind: 'logs' }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

/** Layout from My-server-Settings-Boot-Kernel.png: named grid areas under the stats row. */
const AREAS = `"kernels kernels info info" "grub grub info info" "grub grub order order" "grub grub initramfs side" "logs params params side"`;

/** My Server › Settings › Boot & Kernel. */
export function BootView() {
  const router = useRouter();
  const { activeId, can, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('packages:manage');
  const canPower = localManage && can('system:power');
  const summary = useBootSummary();
  const info = useKernelInfo();
  const cfg = useBootloader();
  const order = useBootOrder();
  const log = useBootLog(400);
  const fetching = summary.isFetching || info.isFetching || cfg.isFetching || order.isFetching;
  const fb = useFeedback();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [paramsKernel, setParamsKernel] = useState('*');
  const [settingDefault, setSettingDefault] = useState<string | null>(null);

  const saveCfg = useSaveBootloader();
  const reset = useResetBootloader();
  const update = useUpdateBootloader();
  const params = useSetKernelParams();
  const setDefault = useSetDefaultKernel();
  const setOrder = useSetBootOrder();
  const entryAction = useBootEntryAction();
  const initramfs = useRegenerateInitramfs();
  const removeKernel = useRemoveKernel();
  const reboot = useRebootServer();
  const moduleCmd = useKernelModule();

  const kernels = summary.data?.kernels ?? [];
  const current = selected ?? kernels.find((k) => k.running)?.version ?? kernels[0]?.version ?? null;
  const config = useKernelConfig(dialog?.kind === 'config' ? dialog.version : null);
  const fullLog = useBootLog(dialog?.kind === 'logs' ? 3000 : 400);
  const c = cfg.data;
  const bootloaderBusy = saveCfg.isPending ? 'save' : reset.isPending ? 'reset' : update.isPending ? 'update' : null;

  const onSetDefault = (k: BootKernel) => {
    if (!k.entryId) return;
    setSettingDefault(k.version);
    void fb.run(setDefault.mutateAsync({ entryId: k.entryId }), `${k.version} boots by default from now on.`).finally(() => setSettingDefault(null));
  };
  const onKernelAction = (k: BootKernel, a: KernelAction) => {
    if (a === 'config') return setDialog({ kind: 'config', version: k.version });
    if (a === 'boot-once' && k.entryId) {
      if (!canPower) return fb.setError(t('Power management permission is required to reboot this server.'));
      return setDialog({ kind: 'confirm', title: t('Reboot into {version}?', { version: k.version }), body: t('The server restarts now and boots this kernel once; the next boot uses the default again. Containers, VMs and this app stop until it is back.'), confirm: t('Reboot Now'), run: () => reboot.mutateAsync({ mode: 'once', entryId: k.entryId! }).then(() => fb.setNotice(t('The server is restarting — temporary disconnection is expected while it reboots.'))) });
    }
    if (a === 'remove')
      return setDialog({
        kind: 'confirm',
        title: t('Remove kernel {version}?', { version: k.version }),
        body: t('Removes the package {package} with {packageManager}. {v3}', { package: k.package, packageManager: summary.data?.packageManager, v3: k.isDefault ? 'It is the default kernel — the boot menu falls back to another one.' : '' }),
        confirm: t('Remove Kernel'),
        run: () => removeKernel.mutateAsync({ version: k.version }).then(() => fb.setNotice(t('Removed {version}.', { version: k.version }))),
      });
  };
  const onEntry = (e: BootOrderEntry | null, a: BootEntryAction) => {
    const run = () => fb.run(entryAction.mutateAsync({ num: e?.num, action: a }), a === 'next' ? `${e?.label} boots next time only.` : a === 'clear-next' ? 'Cleared the one-time boot entry.' : `${e?.label} ${a}d.`);
    if (a === 'disable' && e) return setDialog({ kind: 'confirm', title: t('Disable {label}?', { label: e.label }), body: t('The firmware skips this entry until it is enabled again.'), confirm: t('Disable'), run });
    void run();
  };

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Power}
          crumb={t('Boot & Kernel')}
          title={t('Boot & Kernel')}
          subtitle={t('Manage GRUB, kernel versions, boot configuration and system startup settings for your {v1} server.', { v1: summary.data?.osName.split(' ')[0] ?? 'Linux' })}
          updatedAt={summary.dataUpdatedAt || undefined}
          refreshing={fetching}
          onRefresh={() => void invalidate([['server', 'boot']])}
        />
      }
    >
      <div key={activeId}>
      <BootStats s={summary.data} />
      {(fb.error || fb.notice || summary.error) && (
        <div className="mt-[0.5rem]">
          <FeedbackBar error={fb.error ?? summary.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      <div className="mt-[0.7rem] grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[26.6rem_12.6rem_14.1rem_minmax(0,1fr)] lg:grid-rows-[16.7rem_2.4rem_12.8rem_3.45rem_minmax(0,1fr)] gap-x-[0.5rem] gap-y-[0.6rem]" style={{ gridTemplateAreas: AREAS }}>
        <InstalledKernelsCard
          kernels={kernels}
          loading={summary.isLoading}
          selected={current}
          canInstall={canManage && !!summary.data?.packageManager}
          busy={settingDefault}
          onSelect={(v) => {
            setSelected(v);
            if (c?.perKernelParams) setParamsKernel(v);
          }}
          onRefresh={() => void invalidate([['server', 'boot']])}
          onInstall={() => setDialog({ kind: 'install' })}
          onSetDefault={onSetDefault}
          onAction={onKernelAction}
        />
        <KernelInfoCard info={info.data} onConfig={() => setDialog({ kind: 'config', version: info.data?.version ?? current ?? '' })} onModules={() => setDialog({ kind: 'modules' })} onLogs={() => router.push('/server/settings/logs?source=kernel')} />
        <BootloaderCard
          cfg={c}
          busy={bootloaderBusy}
          canManage={canManage}
          onEdit={() => setDialog({ kind: 'edit' })}
          onSave={(v) => void fb.run(saveCfg.mutateAsync(v), 'Boot settings saved.')}
          onReset={() => setDialog({ kind: 'confirm', title: t('Reset to default?'), body: t('Restores {configPath} as it was before Servix first changed it{v2}.', { configPath: c?.configPath, v2: c?.updateCommand ? ', then regenerates the boot menu' : '' }), confirm: t('Reset'), run: () => reset.mutateAsync().then(() => fb.setNotice(t('Configuration restored.'))) })}
          onUpdate={() => void fb.run(update.mutateAsync(), 'Boot menu regenerated.')}
        />
        <BootOrderCard order={order.data} canManage={canManage} busy={setOrder.isPending} onSave={(nums) => void fb.run(setOrder.mutateAsync({ order: nums }), 'Boot order saved.')} onEntry={onEntry} />
        <InitramfsCard tool={summary.data?.initramfsTool} busy={initramfs.isPending} canManage={canManage} onRegenerate={() => void fb.run(initramfs.mutateAsync(), 'Initramfs images regenerated.')} />
        <div className="flex min-h-0 flex-col gap-[0.6rem] [grid-area:side]">
          <KernelModulesCard canManage={canManage} onList={() => setDialog({ kind: 'modules' })} onLoad={() => setDialog({ kind: 'module' })} />
          <RecoveryCard
            hasRecovery={!!c?.recoveryEntryId}
            canManage={canPower}
            onRecovery={() => setDialog({ kind: 'confirm', title: t('Boot to recovery mode?'), body: t('The server restarts now into the recovery entry (single-user, no network). You will need a screen and keyboard on the server to use it; the next normal boot returns to the default.'), confirm: t('Reboot to Recovery'), run: () => reboot.mutateAsync({ mode: 'recovery' }).then(() => fb.setNotice(t('The server is restarting into recovery mode — temporary disconnection is expected while it reboots.'))) })}
            onAdvanced={() => setDialog({ kind: 'advanced' })}
          />
        </div>
        <BootLogsCard lines={log.data?.lines} onViewAll={() => setDialog({ kind: 'logs' })} />
        <KernelParamsCard cfg={c} kernels={kernels} kernel={paramsKernel} onKernel={setParamsKernel} busy={params.isPending} canManage={canManage} onApply={(p, k) => void fb.run(params.mutateAsync({ params: p, kernel: k }), 'Kernel parameters saved — they apply from the next boot.')} />
      </div>

      {dialog?.kind === 'install' && <InstallKernelDialog packageManager={summary.data?.packageManager ?? null} onDone={(p) => fb.setNotice(t('Installed {p}. Reboot to use it.', { p }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && c?.configPath && <EditBootloaderDialog path={c.configPath} content={c.content} regenerates={!!c.updateCommand} onSaved={() => fb.setNotice(t('Configuration saved.'))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'modules' && <ModulesDialog canManage={canManage} onUnload={(name) => setDialog({ kind: 'confirm', title: t('Unload {name}?', { name }), body: t('Hardware or filesystems that use this module stop working until it is loaded again.'), confirm: t('Unload'), run: () => moduleCmd.mutateAsync({ name, action: 'unload' }).then(() => fb.setNotice(t('Unloaded {name}.', { name }))) })} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'module' && <ModuleActionDialog initial={dialog.name} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'advanced' && <AdvancedBootDialog summary={summary.data} cfg={c} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'config' && <TextViewerDialog title={t('Kernel Config — {version}', { version: dialog.version })} subtitle={config.data?.path} text={config.data?.text} loading={config.isLoading} error={config.error?.message} fileName={`config-${dialog.version}`} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'logs' && <TextViewerDialog title={t('Boot Logs')} subtitle={fullLog.data ? t('This boot, from {source}', { source: fullLog.data.source }) : undefined} text={fullLog.data?.lines.join('\n')} loading={fullLog.isLoading} error={fullLog.error?.message} fileName="boot.log" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
      </div>
    </SettingsShell>
  );
}
