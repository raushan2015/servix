// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HealthCheckResult } from '@servix/types';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { PageHeader } from '@/components/page/page-header';
import { useMe } from '@/features/profile/api/queries';
import { useNow } from '@/lib/use-now';
import { useHealthCheck } from './api/actions/use-health-check';
import { useRestartService } from './api/actions/use-restart-service';
import { useAiAgents } from '@/features/ai-agents/api/queries';
import { useResources, useService, useServices, useSystemEvents, useSystemsOverview } from './api/queries';
import { InfrastructureResources } from './components/bottom/infrastructure-resources';
import { RecentSystemActivity } from './components/bottom/recent-system-activity';
import { SystemInspector, type InspectorTab } from './components/inspector/system-inspector';
import { ApiLinks } from './components/api-links';
import type { ServiceRowAction } from './components/service-row-menu';
import { ServiceTabs } from './components/service-tabs';
import { ServicesTable } from './components/services-table';
import { SystemsKpis } from './components/systems-kpis';
import { SystemTopology } from './components/topology/system-topology';
import { DEFAULT_SERVICE, SERVICE_TABS, type ServiceTab } from './systems-format';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';

/** docs/design/mockups/Systems-page.PNG — selected service kept in ?service=. */
export function SystemsView() {
  const { activeId, isRemote } = useActiveServer();
  return <SystemsViewContent key={activeId} isRemote={isRemote} />;
}

function SystemsViewContent({ isRemote }: { isRemote: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedKey = params.get('service') ?? DEFAULT_SERVICE;

  const overview = useSystemsOverview();
  const services = useServices();
  const service = useService(selectedKey);
  const resources = useResources();
  const events = useSystemEvents(5);
  const healthCheck = useHealthCheck();
  const restart = useRestartService();
  const canManageServer = !isRemote && (useMe().data?.permissions.includes('server:manage') ?? false);
  // The AI agents on the server are the owner's to see.
  const agents = useAiAgents(canManageServer);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const now = useNow()?.getTime() ?? services.dataUpdatedAt;

  const [tab, setTab] = useState<ServiceTab>('services');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [check, setCheck] = useState<HealthCheckResult | null>(null);

  const all = useMemo(() => services.data ?? [], [services.data]);
  const counts = useMemo(() => Object.fromEntries(SERVICE_TABS.map(({ id }) => [id, all.filter((s) => s.kinds.includes(id)).length])) as Record<ServiceTab, number>, [all]);
  const visible = all.filter((s) => s.kinds.includes(tab));

  const select = (key: string) => {
    const next = new URLSearchParams(params);
    next.set('service', key);
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const runCheck = (key: string) => {
    if (isRemote) return;
    return healthCheck.mutate(key, { onSuccess: setCheck });
  };
  const onRowAction = (key: string, a: ServiceRowAction) => {
    select(key);
    if (a === 'logs') setInspectorTab('logs');
    else if (a === 'inspect') setInspectorTab('overview');
    else runCheck(key);
  };

  return (
    <>
      <section className="lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.35rem]">
        <RemoteReadOnlyBanner />
        <PageHeader title={t('Systems')} subtitle={t('The services Servix itself runs on, and the server under them.')} actions={<ApiLinks />} />
        <div className="mt-[0.55rem]">
          <SystemsKpis data={overview.data} />
        </div>
        <div className="mt-[0.9rem] flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-line bg-panel">
          <SystemTopology services={all} agents={agents.data?.tools} selectedKey={selectedKey} onSelect={select} />
          <ServiceTabs active={tab} counts={counts} onChange={setTab} />
          <ServicesTable services={visible} now={now} selectedKey={selectedKey} onSelect={select} onAction={onRowAction} />
        </div>
      </section>

      <div className="lg:col-start-3 lg:row-start-1 flex min-h-0 w-[19.3rem] max-lg:max-w-full flex-col gap-[0.9rem] pt-[0.35rem]">
        <SystemInspector
          service={service.data}
          now={now}
          tab={inspectorTab}
          onTab={setInspectorTab}
          onHealthCheck={() => runCheck(selectedKey)}
          checking={healthCheck.isPending}
          check={check}
          canRestart={canManageServer}
          restarting={restart.isPending}
          onRestart={() => setConfirmRestart(true)}
        />
      </div>

      <div className="lg:col-span-3 lg:col-start-1 lg:row-start-2 grid lg:h-[10.6rem] grid-cols-1 sm:grid-cols-2 lg:grid-cols-[27.6rem_minmax(0,1fr)] gap-[0.75rem] pl-[0.5rem]">
        <InfrastructureResources data={resources.data} />
        <RecentSystemActivity events={events.data} />
      </div>
      {confirmRestart && service.data && (
        <ConfirmDialog
          title={t('Restart {name}?', { name: service.data.name })}
          body={service.data.key === 'control-plane-api' ? t('The API restarts after answering; the app reconnects in a few seconds.') : t('Its container restarts now; anything using it waits until it is back (usually a few seconds).')}
          confirm={t('Restart')}
          onConfirm={() => restart.mutateAsync(selectedKey)}
          onClose={() => setConfirmRestart(false)}
        />
      )}
    </>
  );
}
