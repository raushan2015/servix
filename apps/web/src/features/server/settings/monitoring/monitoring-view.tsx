// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity } from 'lucide-react';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useServerApi } from '@/lib/use-server-api';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { useMonitoringOverview } from './api/use-monitoring-overview';
import { SummaryCards } from './components/summary-cards';
import { useState } from 'react';
import { NavTabs, type MonitoringTab } from './components/nav-tabs';
import { ChartsRow } from './components/charts-row';
import { ServicesAndAlertsRow } from './components/services-and-alerts-row';
import { SettingsRow } from './components/settings-row';
import { t } from '@/lib/i18n';

export function MonitoringView() {
  const { activeId, invalidate } = useServerApi();
  const { data, isFetching, dataUpdatedAt } = useMonitoringOverview();

  const [tab, setTab] = useState<MonitoringTab>('Overview');
  const on = (...tabs: MonitoringTab[]) => tab === 'Overview' || tabs.includes(tab);

  const refreshAll = () => {
    void invalidate([['server', 'monitoring']]);
  };

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={Activity}
        crumb={t('Monitoring & Alerts')}
        title={t('Monitoring & Alerts')}
        subtitle={t('Monitor system health, performance, services, and receive real-time alerts. Configure thresholds and notification channels to stay informed.')}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={refreshAll}
      />
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] gap-x-[0.8rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        <div className="flex min-h-0 flex-col gap-[0.8rem] overflow-y-auto pb-8 pr-2">
          <NavTabs active={tab} onChange={setTab} />
          {data && (
            <>
              {on('System Metrics') && <SummaryCards summary={data.summary} />}
              {on('System Metrics') && <ChartsRow charts={data.charts} />}
              {on('Services', 'Alerts') && <ServicesAndAlertsRow services={data.services} recentAlerts={data.recentAlerts} alertSummary={data.alertSummary} />}
              {on('Alerts', 'Notification Settings') && <SettingsRow channels={data.notificationChannels} rules={data.alertRules} />}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
