// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutoUpdates, HostTask, PackagesOverview } from '@servix/types';
import { Clock } from 'lucide-react';
import { Panel, PanelHeader, Button, CheckBox } from '@servix/ui';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries, useServerApi } from '@/lib/use-server-api';
import { useFeedback } from '../../use-feedback';
import { HostTaskDialog } from '../../components/host-task-dialog';
import { t as tr } from '@/lib/i18n';

/** Automatic updates — the host's real updater (unattended-upgrades/dnf-automatic/cron). */
export function AutomaticUpdatesCard({ data }: { data: PackagesOverview }) {
  void data;
  const fb = useFeedback();
  const { activeId, api: serverApi, key, can } = useServerApi();
  const canManage = can('packages:manage');
  const [draft, setDraft] = useState<AutoUpdates | null>(null);
  const [task, setTask] = useState<HostTask | null>(null);

  const { data: current } = useQuery({
    queryKey: key(qk.packages.auto),
    queryFn: () => serverApi<AutoUpdates>('/server/packages/auto'),
    enabled: !!activeId,
  });

  const value = draft ?? current ?? null;

  const save = useScopedMutation<AutoUpdates, unknown>(
    (serverId, v) =>
      serverAwareApi(serverId, '/server/packages/auto', {
        method: 'POST',
        body: JSON.stringify(v),
        targetResource: 'automatic-updates',
        remoteActionLabel: 'Save automatic update settings',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.packages.auto]),
    {
      onSuccess: () => {
        fb.setNotice(tr('Automatic update settings saved'));
        setDraft(null);
      },
      onError: (e: Error) => fb.setError(e.message || tr('Could not save')),
    },
  );

  const install = useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/auto/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'automatic-updates',
        remoteActionLabel: 'Install automatic updater',
      }),
    () => undefined,
    {
      onSuccess: (t) => setTask(t),
      onError: (e: Error) => fb.setError(e.message || tr('Could not install the updater')),
    },
  );

  const set = (patch: Partial<AutoUpdates>) => setDraft({ ...(value ?? ({} as AutoUpdates)), ...patch } as AutoUpdates);

  const checkbox = (key: 'security' | 'regular' | 'kernel' | 'removeUnused' | 'download', label: string) => {
    const supported = value?.supports?.[key] ?? true;
    return (
      <button
        type="button"
        aria-pressed={!!value?.[key]}
        disabled={!supported || !value?.installed}
        onClick={() => set({ [key]: !value?.[key] } as Partial<AutoUpdates>)}
        className={`flex flex-nowrap items-center gap-3 text-left ${supported && value?.installed ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'}`}
        title={supported ? undefined : tr('This host’s updater does not support this option')}
      >
        <CheckBox checked={!!value?.[key]} />
        <span className="text-sm text-ink">{label}</span>
      </button>
    );
  };

  return (
    <Panel className="flex flex-col p-4">
      {task && <HostTaskDialog title={task.title} taskId={task.id} onDone={() => setTask(null)} onClose={() => setTask(null)} />}
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-brand" />
            {tr('Automatic Updates')}
            {value && <span className="text-xs font-normal text-ink-2">— {value.installed ? `via ${value.tool}` : tr('not installed')}</span>}
          </div>
        }
        action={
          <div className="flex items-center gap-2">
            <button
              aria-label={tr('Toggle automatic updates')}
              disabled={!value?.installed}
              onClick={() => set({ enabled: !value?.enabled })}
              className={`flex h-5 w-9 items-center rounded-full p-1 transition-colors ${value?.enabled ? 'bg-green-500' : 'bg-ink-3'} ${!value?.installed ? 'opacity-40' : 'cursor-pointer'}`}
            >
              <div className={`h-3.5 w-3.5 rounded-full bg-white transition-transform ${value?.enabled ? 'translate-x-3.5' : ''}`} />
            </button>
            <span className={`text-sm ${value?.enabled ? 'text-green-500' : 'text-ink-2'}`}>{value?.enabled ? tr('Enabled') : tr('Disabled')}</span>
          </div>
        }
      />
      <p className="mt-1 text-[0.8rem] text-ink-2">
        {value?.installed ? tr('Configure automatic security updates and system maintenance.') : tr('No automatic-update tool is installed on this server yet.')}
      </p>

      {value && !value.installed && (
        <div className="mt-3 rounded-lg border border-line bg-panel p-3">
          <p className="mb-2 text-xs text-ink-2">
            {tr('Install')} <span className="text-white">{value.package}</span> {tr('to enable unattended updates on this host.')}
          </p>
          <Button variant="primary" onClick={() => install.mutate()} disabled={!canManage || install.isPending}>
            {install.isPending ? tr('Starting…') : tr('Install {package}', { package: value.package })}
          </Button>
        </div>
      )}

      <div className="mt-6 flex gap-6 max-lg:flex-col">
        <div className="flex flex-1 flex-col gap-3">
          {checkbox('security', tr('Install security updates automatically (recommended)'))}
          {checkbox('regular', tr('Install regular updates automatically'))}
          {checkbox('kernel', tr('Install kernel updates automatically'))}
          {checkbox('removeUnused', tr('Remove unused packages automatically'))}
          {checkbox('download', tr('Download updates automatically'))}
        </div>

        <div className="flex flex-1 flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">{tr('Schedule')}</span>
            <select
              value={value?.schedule ?? 'daily'}
              disabled={!value?.installed}
              onChange={(e) => set({ schedule: e.target.value as AutoUpdates['schedule'] })}
              className="rounded-md border border-line bg-panel px-3 py-1.5 text-sm text-ink outline-none disabled:opacity-40"
            >
              <option value="daily">{tr('Daily')}</option>
              <option value="weekly">{tr('Weekly')}</option>
            </select>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">{tr('Time')}</span>
            <input
              type="time"
              disabled={!value?.installed || !(value?.supports?.time ?? true)}
              value={value?.time ?? '03:00'}
              onChange={(e) => set({ time: e.target.value })}
              className="rounded-md border border-line bg-panel px-3 py-1.5 text-sm text-ink outline-none disabled:opacity-40"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">{tr('On Battery Power')}</span>
            <select
              value={value?.onBattery ?? 'skip'}
              disabled={!value?.installed || !(value?.supports?.onBattery ?? true)}
              onChange={(e) => set({ onBattery: e.target.value as AutoUpdates['onBattery'] })}
              className="rounded-md border border-line bg-panel px-3 py-1.5 text-sm text-ink outline-none disabled:opacity-40"
            >
              <option value="skip">{tr('Do not run')}</option>
              <option value="run">{tr('Run anyway')}</option>
            </select>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">{tr('Send Notifications')}</span>
            <button
              aria-label={tr('Toggle notifications')}
              disabled={!value?.installed || !(value?.supports?.notify ?? true)}
              onClick={() => set({ notify: !value?.notify })}
              className={`flex h-5 w-9 items-center rounded-full p-1 transition-colors ${value?.notify ? 'bg-brand' : 'bg-ink-3'} ${!value?.installed || !(value?.supports?.notify ?? true) ? 'opacity-40' : 'cursor-pointer'}`}
            >
              <div className={`h-3.5 w-3.5 rounded-full bg-white transition-transform ${value?.notify ? 'translate-x-3.5' : ''}`} />
            </button>
          </div>
          <div className="mt-2 flex justify-end">
            <Button variant="primary" disabled={!canManage || !draft || !value?.installed} onClick={() => value && save.mutate(value)}>
              {tr('Apply Settings')}
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}
