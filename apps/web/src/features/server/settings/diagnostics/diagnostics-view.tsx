// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useServerApi } from '@/lib/use-server-api';
import { Stethoscope } from 'lucide-react';
import { useDiagnosticsOverview } from './api/queries/use-diagnostics-overview';
import { useState } from 'react';
import { DiagnosticsTabs, type DiagnosticTab } from './components/diagnostics-tabs';
import { StatusCards } from './components/status-cards';
import { SystemInformation } from './components/system-information';
import { ResourceUsage } from './components/resource-usage';
import { StorageHealth } from './components/storage-health';
import { DiagnosticTools } from './components/diagnostic-tools';
import { DiagnosticLogs } from './components/diagnostic-logs';
import { DiagnosticReports } from './components/diagnostic-reports';
import { t } from '@/lib/i18n';

/** The diagnostic tools a tab offers (all of them when it has no entry). */
const TOOL_FOR: Partial<Record<DiagnosticTab, string[]>> = {
  'System Checks': ['system', 'performance'],
  'Hardware Diagnostics': ['hardware', 'performance'],
  'Network Diagnostics': ['network'],
  'Storage Diagnostics': ['storage'],
  'Service Diagnostics': ['service'],
};

export function DiagnosticsView() {
  const { activeId } = useServerApi();
  const { data, dataUpdatedAt, isFetching, refetch } = useDiagnosticsOverview();
  const [tab, setTab] = useState<DiagnosticTab>('Overview');
  /** Which sections a tab shows; Overview shows everything. */
  const on = (...tabs: DiagnosticTab[]) => tab === 'Overview' || tabs.includes(tab);

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={Stethoscope}
        crumb={t('Diagnostics')}
        title={t('Diagnostics')}
        subtitle={t('Run system diagnostics, check health, and troubleshoot issues. View system information, run tests, and generate diagnostic reports.')}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={() => refetch()}
      />
      
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] lg:grid-rows-[1fr] gap-x-[0.8rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        
        <div className="flex min-h-0 flex-col gap-[0.7rem] overflow-y-auto pr-2 pb-4">
          <DiagnosticsTabs active={tab} onChange={setTab} />
          
          {data ? (
            <div className="flex flex-col gap-[0.7rem]">
              {on('System Checks', 'Service Diagnostics') && <StatusCards data={data} />}

              {on('System Checks', 'Hardware Diagnostics', 'Network Diagnostics') && (
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-[0.7rem]">
                  {on('System Checks', 'Hardware Diagnostics') && <SystemInformation data={data.systemInfo} refreshing={isFetching} onRefresh={() => void refetch()} />}
                  {on('Hardware Diagnostics', 'Network Diagnostics') && <ResourceUsage data={data.resourceUsage} />}
                </div>
              )}

              {on('Hardware Diagnostics', 'Storage Diagnostics') && <StorageHealth data={data.storageHealth} />}

              {tab !== 'Report & Export' && <DiagnosticTools only={TOOL_FOR[tab]} />}

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-[0.7rem]">
                {on('System Checks', 'Service Diagnostics') && <DiagnosticLogs logs={data.logs} refreshing={isFetching} onRefresh={() => void refetch()} />}
                {on('Report & Export') && <DiagnosticReports reports={data.reports} />}
              </div>
            </div>
          ) : (
            <div className="flex h-40 items-center justify-center text-ink-3">{t('Loading...')}</div>
          )}
        </div>
      </div>
    </section>
  );
}
