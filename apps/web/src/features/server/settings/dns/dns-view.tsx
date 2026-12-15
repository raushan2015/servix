// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity, CheckCircle2, FileText, Globe, Search, Server } from 'lucide-react';
import { useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { useFeedback } from '../use-feedback';
import { SettingsHeader } from '../components/settings-header';
import { SettingsShell } from '../components/settings-shell';
import { StatTile } from '../components/stat-tile';
import { useDnsOverview } from './api/queries';

import { CacheStatistics } from './components/cache-statistics';
import { DnsQueryLogs } from './components/dns-query-logs';
import { DnsResolutionTest } from './components/dns-resolution-test';
import { DnsResolverSettingsCard } from './components/dns-resolver-settings';
import { DnsServerConfig } from './components/dns-server-config';
import { HostFileEntries } from './components/host-file-entries';
import { t } from '@/lib/i18n';

export function DnsView() {
  const { activeId, can, invalidate } = useServerApi();
  const { data: dns, isFetching, dataUpdatedAt } = useDnsOverview();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('network:manage');
  const fb = useFeedback();
  const os = useServerOverview('summary').data?.system.osName ?? 'server';
  const tone = dns?.status === 'Offline' ? 'red' : dns?.status === 'Degraded' ? 'amber' : 'green';
  const up = dns?.servers.filter((s) => s.reachable).length ?? 0;

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Globe}
          crumb={t('DNS & Host Resolution')}
          title={t('DNS & Host Resolution')}
          subtitle={t('Configure DNS servers, local name resolution, domain search, and host overrides for your {os}.', { os })}
          updatedAt={dataUpdatedAt || undefined}
          refreshing={isFetching}
          onRefresh={() => void invalidate([['server', 'dns']])}
        />
      }
    >
      <div key={activeId}>
      <div className="mt-[0.5rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[0.8rem]">
        <StatTile icon={CheckCircle2} tone={tone} label={t('DNS Status')} value={dns?.status ?? '…'} sub={dns ? (dns.servers.length ? t('{up} of {length} servers responding', { up, length: dns.servers.length }) : t('No upstream server configured')) : ''} compact />
        <StatTile icon={Server} tone="blue" label={t('Active DNS Servers')} value={dns?.activeServers ?? '…'} sub={dns ? t('Managed by {manager}', { manager: dns.manager }) : ''} compact />
        <StatTile icon={FileText} tone="blue" label={t('Local Host Entries')} value={dns?.localHostEntries ?? '…'} sub={t('/etc/hosts mappings')} compact />
        <StatTile icon={Search} tone="blue" label={t('Domain Search')} value={dns?.domainSearchCount ?? '…'} sub={t('Search domains configured')} compact />
        <StatTile icon={Activity} tone="blue" label={t('DNS Query Rate')} value={dns?.queryLogging ? `${dns.queryRate} req/min` : '—'} sub={dns?.queryLogging ? t('Last 5 minutes') : t('Query logging is off')} compact />
      </div>
      <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />

      <div className="mt-[0.8rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2 gap-[0.8rem] overflow-y-auto pb-[2rem]">
        <div className="flex flex-col gap-[0.8rem]">
          <DnsServerConfig overview={dns} canManage={canManage} report={fb.run} />
          <HostFileEntries hosts={dns?.hosts ?? []} canManage={canManage} report={fb.run} />
          <DnsQueryLogs logs={dns?.logs ?? []} queryLogging={dns?.queryLogging} />
        </div>
        <div className="flex flex-col gap-[0.8rem]">
          <DnsResolverSettingsCard overview={dns} canManage={canManage} report={fb.run} />
          <DnsResolutionTest />
          <CacheStatistics overview={dns} canManage={canManage} report={fb.run} />
        </div>
      </div>
      </div>
    </SettingsShell>
  );
}
