// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, Settings, Zap } from 'lucide-react';
import type { UpsDeviceSummary, UpsQuickActionPayload } from '@servix/types';
import { FormDialog } from '@/components/form/form-dialog';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { TextViewerDialog } from '../components/text-viewer-dialog';
import { useRunUpsAction } from './api/actions/use-run-ups-action';
import { useSaveGlobalSettings } from './api/actions/use-save-global-settings';
import { useSaveUps } from './api/actions/use-save-ups';
import { useUpsOverview } from './api/use-ups-overview';
import { DeviceDetail } from './components/device-detail';
import { DevicesTable } from './components/devices-table';
import { AddUpsDialog } from './components/modals/add-ups-dialog';
import { GlobalSettingsDialog } from './components/modals/global-settings-dialog';
import { SummaryCards } from './components/summary-cards';
import { t } from '@/lib/i18n';

export function UpsView() {
  const { activeId, can, api: serverApi, invalidate } = useServerApi();
  const permissions = useMe().data?.permissions ?? [];
  const canManage = permissions.includes('server:manage') && can('system:config');
  const canOperate = permissions.includes('server:operate') && can('system:config');
  const [selectedId, setSelectedId] = useState<string>();
  const [timeRange, setTimeRange] = useState('24h');
  const { data, isFetching, isPending, error, dataUpdatedAt } = useUpsOverview(
    selectedId,
    timeRange,
  );
  const actionMutation = useRunUpsAction();
  const saveUpsMutation = useSaveUps();
  const saveGlobalMutation = useSaveGlobalSettings();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<UpsDeviceSummary>();
  const [globalOpen, setGlobalOpen] = useState(false);
  const [logs, setLogs] = useState<string>();
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<UpsQuickActionPayload>();
  const [removing, setRemoving] = useState<UpsDeviceSummary>();
  const refresh = () => {
    void invalidate([['server', 'ups']]);
  };
  const configure = (device: UpsDeviceSummary) => {
    setEditing(device);
    setAddOpen(true);
  };
  async function requestAction(payload: UpsQuickActionPayload) {
    if (payload.action !== 'view_logs') {
      setAction(payload);
      return;
    }
    try {
      const result = await actionMutation.mutateAsync(payload);
      setLogs(result.output ?? result.message);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : t('Unable to retrieve logs.'));
    }
  }
  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 min-w-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={Zap}
        crumb={t('UPS')}
        title={t('UPS')}
        subtitle={t(
          'Monitor, configure and manage your UPS devices with advanced control and automatic shutdown protection.',
        )}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={refresh}
      />
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 gap-x-[0.8rem] lg:grid-cols-[12.35rem_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto pb-8 pr-2 scrollbar-thin [&>*]:shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-1 px-4 py-3">
            <span className="text-sm text-ink">
              {t('Network UPS Tools')}:{' '}
              {data?.summary.serviceStatus ?? (isPending ? t('Connecting…') : t('Unavailable'))}
            </span>
            {canManage && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!data}
                  onClick={() => {
                    setEditing(undefined);
                    setAddOpen(true);
                  }}
                  className="flex items-center gap-1 rounded border border-line px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  <Plus size={14} />
                  {t('Add / Discover UPS')}
                </button>
                <button
                  type="button"
                  disabled={!data}
                  onClick={() => setGlobalOpen(true)}
                  className="flex items-center gap-1 rounded border border-line px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  <Settings size={14} />
                  {t('Global Settings')}
                </button>
              </div>
            )}
          </div>
          {isPending && (
            <p role="status" className="p-4 text-sm text-ink-3">
              {t('Connecting to the UPS monitor…')}
            </p>
          )}
          {error && (
            <div role="alert" className="rounded border border-red/30 p-4 text-sm text-red">
              {error.message}{' '}
              <button type="button" onClick={refresh} className="underline">
                {t('Retry')}
              </button>
            </div>
          )}
          {notice && (
            <p role="status" className="rounded border border-line p-3 text-sm">
              {notice}
            </p>
          )}
          {data?.connectionError && (
            <div
              role="alert"
              className="rounded border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-400"
            >
              <p>{data.connectionError}</p>
              <p className="mt-1 text-ink-3">
                {t(
                  'Set the NUT server address in Global Settings. Install and configure NUT on the server connected to your UPS, or connect to an existing NUT server.',
                )}
              </p>
              {canManage && (
                <Link
                  href="/server/settings/tools"
                  className="mt-2 inline-block font-medium underline"
                >
                  {t('Manage UPS tools in Server Tools')}
                </Link>
              )}
            </div>
          )}
          {data && (
            <>
              <SummaryCards summary={data.summary} />
              {!data.devices.length && (
                <div className="rounded-lg border border-line p-8 text-center">
                  <h2 className="font-semibold">{t('No UPS devices connected')}</h2>
                  <p className="mt-2 text-sm text-ink-3">
                    {t(
                      'Discover devices from your NUT server or add a remote UPS connection to begin monitoring.',
                    )}
                  </p>
                </div>
              )}
              {!!data.devices.length && (
                <DevicesTable
                  devices={data.devices}
                  selectedId={data.selectedDevice?.id ?? ''}
                  onSelect={setSelectedId}
                  onConfigure={configure}
                  onRemove={setRemoving}
                  canManage={canManage}
                />
              )}
              {data.selectedDevice && (
                <DeviceDetail
                  key={data.selectedDevice.id}
                  selectedDevice={data.selectedDevice}
                  recentEvents={data.recentEvents}
                  onAction={requestAction}
                  isActionPending={actionMutation.isPending || !!error}
                  onConfigure={() => {
                    const dev = data.devices.find((d) => d.id === data.selectedDevice?.id);
                    if (dev) configure(dev);
                  }}
                  canManage={canManage}
                  canOperate={canOperate}
                  timeRange={timeRange}
                  onTimeRange={setTimeRange}
                  shutdownDelay={data.globalSettings.shutdownDelay}
                />
              )}
            </>
          )}
        </div>
      </div>
      {addOpen && data && (
        <AddUpsDialog
          device={editing}
          defaults={data.globalSettings}
          onSave={async (input) => {
            const saved = await saveUpsMutation.mutateAsync(input);
            setSelectedId(saved.id);
            setNotice(t('UPS settings saved.'));
          }}
          onClose={() => setAddOpen(false)}
        />
      )}
      {globalOpen && data && (
        <GlobalSettingsDialog
          settings={data.globalSettings}
          onSave={async (input) => {
            await saveGlobalMutation.mutateAsync(input);
            setSelectedId(undefined);
          }}
          onClose={() => setGlobalOpen(false)}
        />
      )}
      {action && (
        <FormDialog
          id="confirm-ups-action"
          title={t('Confirm UPS Action')}
          submit={t('Confirm Action')}
          danger
          onClose={() => setAction(undefined)}
          onSubmit={async () => {
            const result = await actionMutation.mutateAsync(action);
            setNotice(result.message);
          }}
        >
          <p className="text-sm">
            {action.action === 'graceful_shutdown'
              ? t(
                  'This shuts down the managed host now. The panel and running services will become unavailable.',
                )
              : t(
                  'This sends a real hardware command. Outlet commands can interrupt power, and calibration discharges the battery.',
                )}
          </p>
          <p className="break-all font-mono text-sm">
            {action.deviceId}: {action.command ?? t('Host shutdown')}
          </p>
        </FormDialog>
      )}
      {removing && (
        <FormDialog
          id="remove-ups"
          title={t('Remove UPS Connection')}
          submit={t('Remove')}
          danger
          onClose={() => setRemoving(undefined)}
          onSubmit={async () => {
            await serverApi('/server/ups/remove', {
              method: 'POST',
              body: JSON.stringify({ id: removing.id }),
              requiresStepUp: true,
              targetResource: removing.name,
              remoteActionLabel: `Remove UPS ${removing.name}`,
            });
            setSelectedId(undefined);
            refresh();
          }}
        >
          <p className="text-sm">
            {t(
              'Remove saved settings and disable Servix shutdown protection for this UPS? Devices discovered from the global NUT server will remain visible.',
            )}
          </p>
          <p className="font-medium">{removing.name}</p>
        </FormDialog>
      )}
      {logs !== undefined && (
        <TextViewerDialog
          title={t('UPS Monitor Logs')}
          subtitle={t('Recorded events from the host agent')}
          text={logs}
          fileName="ups-monitor.log"
          onClose={() => setLogs(undefined)}
        />
      )}
    </section>
  );
}
