// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useServerApi } from '@/lib/use-server-api';
import { useTimeOverview } from './api/use-time-overview';
import { Clock } from 'lucide-react';
import { useState } from 'react';
import { TimeSummaryCards } from './components/time-summary-cards';
import { NtpConfiguration } from './components/ntp-configuration';
import { NtpServers } from './components/ntp-servers';
import { NtpServerHealth } from './components/ntp-server-health';
import { SynchronizationLogs } from './components/synchronization-logs';
import { TimeInformation } from './components/time-information';
import { QuickActions } from './components/quick-actions';
import { t } from '@/lib/i18n';

export function TimeView() {
  const { activeId } = useServerApi();
  const { data, dataUpdatedAt, isFetching, refetch } = useTimeOverview();
  // Counts the clicks on "Change Time Zone": each one opens the picker in Time Information.
  const [zonePick, setZonePick] = useState(0);

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={Clock}
        crumb={t('Time Synchronization')}
        title={t('Time Synchronization')}
        subtitle={t('Configure and manage time synchronization (NTP) for your Ubuntu server. Keep your system time accurate and in sync with reliable time servers.')}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={() => refetch()}
      />
      
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] lg:grid-rows-[1fr] gap-x-[0.8rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        
        <div className="flex min-h-0 flex-col gap-[0.7rem] overflow-y-auto pr-2">
          {/* Top Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.7rem]">
            <TimeSummaryCards data={data} onChangeZone={() => setZonePick((n) => n + 1)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-[0.7rem] items-start pb-4">
            {/* Left Column */}
            <div className="flex flex-col gap-[0.7rem]">
              <NtpConfiguration config={data?.config} />
              <SynchronizationLogs logs={data?.logs || []} />
            </div>

            {/* Right Column */}
            <div className="flex flex-col gap-[0.7rem]">
              <NtpServers servers={data?.ntpServers || []} />
              <NtpServerHealth />
              <TimeInformation data={data} openPicker={zonePick} />
              <QuickActions data={data} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
