// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostService } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Layers } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { FeedbackBar } from '../components/feedback-bar';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { TextViewerDialog } from '../components/text-viewer-dialog';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { useFeedback } from '../use-feedback';
import { useDaemonReload } from './api/actions/use-daemon-reload';
import { useDeleteService } from './api/actions/use-delete-service';
import { useRunServiceCommand } from './api/actions/use-run-service-command';
import { useServiceAction } from './api/actions/use-service-action';
import { useSetServiceStartup } from './api/actions/use-set-service-startup';
import { useServiceDetail, useServices } from './api/queries';
import { CustomServiceCard } from './components/custom-service-card';
import { CustomServiceDialog } from './components/dialogs/custom-service-dialog';
import { HealthDialog } from './components/dialogs/health-dialog';
import { OverrideDialog } from './components/dialogs/override-dialog';
import { ServiceLogsDialog } from './components/dialogs/service-logs-dialog';
import { ServiceCommandsCard } from './components/service-commands-card';
import { ServiceDetailsCard } from './components/service-details-card';
import { ServiceHealthCard } from './components/service-health-card';
import { ServiceListCard, type ServiceRowAction } from './components/service-list-card';
import { ServiceTemplatesCard } from './components/service-templates-card';
import { ServicesStats } from './components/services-stats';
import { StartupConfigCard } from './components/startup-config-card';
import type { ServiceTemplate } from './service-templates';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { t as tr } from '@/lib/i18n';

type Action = 'start' | 'stop' | 'restart' | 'reload';
type Dialog =
  | { kind: 'custom'; template?: ServiceTemplate }
  | { kind: 'override'; name: string }
  | { kind: 'script'; path: string }
  | { kind: 'logs'; name: string }
  | { kind: 'health' }
  | { kind: 'output'; title: string; text: string }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

const DONE: Record<Action, string> = { start: 'Started', stop: 'Stopped', restart: 'Restarted', reload: 'Reloaded' };

/** My Server › Settings › Services (My-server-Settings-Services.png). */
export function ServicesView() {
  const { activeId, isRemote } = useActiveServer();
  return <ServicesViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function ServicesViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const qc = useQueryClient();
  const { hasScope } = useActiveServer();
  const canManage =
    (useMe().data?.permissions.includes('server:manage') ?? false) &&
    (!isRemote || hasScope('services:manage'));
  const svc = useServices();
  const o = svc.data;
  const os = useServerOverview('summary').data?.system.osName.split(' ')[0];
  const fb = useFeedback();
  const [picked, setPicked] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<'action' | 'startup' | 'command' | null>(null);
  const services = o?.services ?? [];
  const init = o?.init ?? null;
  const systemd = init === 'systemd';
  const byName = (n: string) => services.find((s) => s.name === n || s.unit === n) ?? null;
  const current = (picked && byName(picked)) || byName(o?.health[0]?.name ?? '') || services.find((s) => s.state === 'running') || services[0] || null;
  const detail = useServiceDetail(current?.name ?? null);

  const action = useServiceAction();
  const startup = useSetServiceStartup();
  const command = useRunServiceCommand();
  const reloadUnits = useDaemonReload();
  const del = useDeleteService();

  const refresh = () => void qc.invalidateQueries({ queryKey: isRemote ? ['remote', activeId] : ['server', 'services'] });
  const act = <T,>(b: typeof busy, p: Promise<T>, done: string | ((r: T) => string)) => {
    setBusy(b);
    return fb.run(p, done).finally(() => setBusy(null));
  };
  const run = (s: HostService, a: Action) => {
    const go = () => act('action', action.mutateAsync({ name: s.name, action: a }), `${DONE[a]} ${s.name}.`);
    if (a !== 'stop') return void go();
    setDialog({ kind: 'confirm', title: tr('Stop {name}?', { name: s.name }), body: tr('{v1} stops until it is started again{v2}. Anything that depends on it stops working.', { v1: s.description || s.name, v2: s.startup === 'enabled' ? ' or the server reboots' : '' }), confirm: tr('Stop'), run: go });
  };
  const setMode = (s: HostService, mode: 'enabled' | 'disabled' | 'masked') => void act('startup', startup.mutateAsync({ name: s.name, mode }), mode === 'enabled' ? tr('{name} now starts at boot.', { name: s.name }) : mode === 'disabled' ? tr('{name} no longer starts at boot.', { name: s.name }) : tr('{name} is masked: it will not start, even when another service asks for it.', { name: s.name }));
  const onRow = (s: HostService, a: ServiceRowAction) => {
    setPicked(s.name);
    if (a === 'start' || a === 'stop' || a === 'restart' || a === 'reload') return run(s, a);
    if (a === 'details') return;
    if (a === 'logs') return setDialog({ kind: 'logs', name: s.name });
    if (a === 'enable' || a === 'unmask') return setMode(s, 'enabled');
    if (a === 'disable') return setMode(s, 'disabled');
    if (a === 'mask') return setDialog({ kind: 'confirm', title: tr('Mask {name}?', { name: s.name }), body: tr("{name} is stopped from starting at all — by hand, at boot, or as another service's dependency — until it is unmasked.", { name: s.name }), confirm: tr('Mask'), run: () => startup.mutateAsync({ name: s.name, mode: 'masked' }).then(() => fb.setNotice(tr('{name} is masked.', { name: s.name }))) });
    if (a === 'override') return setDialog({ kind: 'override', name: s.name });
    setDialog({ kind: 'confirm', title: tr('Delete {name}?', { name: s.name }), body: tr('The service is stopped, disabled and its unit file {unit} removed. The program and its files stay.', { unit: s.unit }), confirm: tr('Delete'), run: () => del.mutateAsync({ name: s.name }).then(() => (setPicked(null), fb.setNotice(tr('Deleted the {name} service.', { name: s.name })))) });
  };
  const onBulk = (names: string[], a: 'start' | 'stop' | 'restart') => {
    const targets = names.map(byName).filter((s): s is HostService => !!s && !(a !== 'start' && s.protected));
    const skipped = names.length - targets.length;
    const go = async () => {
      const failed: string[] = [];
      for (const s of targets) await action.mutateAsync({ name: s.name, action: a }).catch(() => failed.push(s.name));
      if (failed.length) throw new Error(`${DONE[a]} ${targets.length - failed.length} of ${targets.length}; failed: ${failed.join(', ')}`);
      return targets.length;
    };
    const msg = (n: number) => `${DONE[a]} ${n} service${n === 1 ? '' : 's'}${skipped ? ` (${skipped} core service${skipped === 1 ? '' : 's'} skipped)` : ''}.`;
    if (a === 'start') return void act('action', go(), msg);
    setDialog({ kind: 'confirm', title: tr('{v1} {length} services?', { v1: a === 'stop' ? 'Stop' : 'Restart', length: targets.length }), body: `${targets.map((s) => s.name).join(', ')}${skipped ? `. ${skipped} core service${skipped === 1 ? ' is' : 's are'} left alone.` : ''}`, confirm: a === 'stop' ? tr('Stop') : tr('Restart'), run: () => go().then((n) => fb.setNotice(msg(n))) });
  };
  const onCommand = (cmd: string) => current && void act('command', command.mutateAsync({ name: current.name, command: cmd }), '').then((r) => r && (fb.dismiss(), setDialog({ kind: 'output', title: `${cmd} — ${current.name}`, text: `${r.output}\n\n(exit code ${r.code ?? '?'})` })));
  const onEdit = () => {
    if (!current) return;
    if (systemd) return setDialog({ kind: 'override', name: current.name });
    if (detail.data?.file) setDialog({ kind: 'script', path: detail.data.file });
  };

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader icon={Layers} crumb={tr('Services')} title={tr('Services Settings')} subtitle={tr('Manage {v1} services, enable/disable services, configure auto-start and view service logs on your {v2} server.', { v1: systemd ? 'systemd' : init === 'openrc' ? 'OpenRC' : init ? 'init' : '', v2: os ?? 'Linux' })} updatedAt={svc.dataUpdatedAt || undefined} refreshing={svc.isFetching || detail.isFetching} onRefresh={refresh} />
      {/* The settings list stops above the bottom cards, which run under it (as in the mockup). */}
      <div className="relative mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)_25.2rem] lg:grid-rows-[5.65rem_minmax(0,1fr)_6.2rem] gap-x-[0.75rem] gap-y-[0.75rem]">
        <div className="lg:row-span-2 flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        <div className="relative lg:col-span-2 grid min-w-0">
          <ServicesStats o={o} />
          {(fb.error || fb.notice || svc.error) && (
            <div className="absolute inset-x-0 top-full z-20 mt-[0.35rem] shadow-lg shadow-black/50">
              <FeedbackBar error={fb.error ?? svc.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
            </div>
          )}
        </div>
        <ServiceListCard services={services} init={init} selected={current?.name ?? null} canManage={canManage} refreshing={svc.isFetching || detail.isFetching} onSelect={setPicked} onAction={onRow} onBulk={onBulk} onRefresh={refresh} onReloadUnits={() => void fb.run(reloadUnits.mutateAsync(), 'Reloaded systemd unit files.')} onCustom={() => setDialog({ kind: 'custom' })} />
        <div className="grid min-h-0 lg:grid-rows-[minmax(0,1fr)_auto_auto] gap-[0.55rem]">
          <ServiceDetailsCard key={`details-${current?.name}`} s={current} d={detail.data?.name === current?.name ? detail.data : undefined} init={init} loading={detail.isLoading} busy={busy === 'action'} canManage={canManage} onAction={(a) => current && run(current, a)} onEdit={onEdit} onLogs={() => current && setDialog({ kind: 'logs', name: current.name })} onPick={(u) => setPicked(u.replace(/\.service$/, ''))} />
          <StartupConfigCard key={`${current?.name}-${current?.startup}`} s={current} init={init} canManage={canManage} busy={busy === 'startup'} onApply={(m) => current && (m === 'masked' ? onRow(current, 'mask') : setMode(current, m))} />
          <ServiceCommandsCard key={`cmd-${current?.name}`} name={current?.name ?? null} init={init} canManage={canManage} busy={busy === 'command'} onRun={onCommand} />
        </div>
        <div className="lg:col-span-3 grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[19.4rem_minmax(0,1fr)_32rem] gap-[0.55rem]">
          <CustomServiceCard canCreate={canManage && systemd} reason={systemd ? undefined : 'Custom services are created as systemd units; this server uses another init system'} onCreate={() => setDialog({ kind: 'custom' })} />
          <ServiceTemplatesCard runtimes={o?.runtimes ?? {}} canCreate={canManage && systemd} onPick={(t) => setDialog({ kind: 'custom', template: t })} />
          <ServiceHealthCard health={o?.health ?? []} loaded={!!o} onSelect={setPicked} onAll={() => o && setDialog({ kind: 'health' })} />
        </div>
      </div>

      {dialog?.kind === 'custom' && <CustomServiceDialog template={dialog.template} runtimes={o?.runtimes ?? {}} taken={services.map((s) => s.name)} onDone={(n, started) => (setPicked(n), fb.setNotice(tr('Created the {n} service{v2}.', { n, v2: started ? ' and started it' : '' })))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'override' && <OverrideDialog name={dialog.name} onDone={fb.setNotice} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'script' && <ConfigFileDialog path={dialog.path} onSaved={(m) => (fb.setNotice(tr('{m}. Restart {v2} to apply it.', { m, v2: current?.name ?? 'the service' })), refresh())} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'logs' && <ServiceLogsDialog name={dialog.name} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'health' && o && <HealthDialog o={o} onSelect={setPicked} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'output' && <TextViewerDialog title={dialog.title} text={dialog.text} fileName="service-command.txt" onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
    </section>
  );
}
