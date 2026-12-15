// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HistoryWindow } from '@servix/types';
import { ServerOff } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useRefreshMetrics } from './api/actions/use-refresh-metrics';
import { useServerHistory, useServerOverview, useServers } from './api/queries';
import { CpuCard } from './components/cpu-card';
import { MemoryCard } from './components/memory-card';
import { MotherboardCard } from './components/motherboard-card';
import { NetworkCard } from './components/network-card';
import { QuickActionsCard, type ServerAction } from './components/quick-actions-card';
import { ResourceTrends } from './components/resource-trends';
import { ServerActivity } from './components/server-activity';
import { ServerHeader } from './components/server-header';
import { StorageDevices } from './components/storage-devices';
import { SystemDetailsDialog } from './components/system-details-dialog';
import { SystemHealthCard } from './components/system-health-card';
import { SystemOverview } from './components/system-overview';
import { TerminalDialog } from './components/terminal-dialog';
import { t } from '@/lib/i18n';

/** My-server-Dashboard.png — live host data from apps/host-agent (via the API). ?action= opens a sidebar quick action. */
export function ServerView() {
  const { activeId, isRemote } = useActiveServer();
  return <ServerDashboardContent key={activeId} isRemote={isRemote} />;
}

function ServerDashboardContent({ isRemote }: { isRemote: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const overview = useServerOverview();
  const servers = useServers();
  const recentHistory = useServerHistory('1h');
  const [window, setWindow] = useState<HistoryWindow>('1h');
  const trends = useServerHistory(window);
  const refresh = useRefreshMetrics();
  const [localDialog, setLocalDialog] = useState<'terminal' | 'details' | null>(null);

  // Sidebar Quick Actions link here with ?action=terminal|details (a dialog) or ?action=refresh.
  const action = params.get('action');
  const dialog = localDialog ?? (action === 'details' || (!isRemote && action === 'terminal') ? action : null);
  const setDialog = (d: 'terminal' | 'details' | null) => {
    setLocalDialog(d);
    if (action) router.replace(pathname, { scroll: false });
  };
  const onAction = (a: ServerAction) => {
    if (isRemote && a !== 'details') return;
    return a === 'refresh' ? refresh.mutate() : setDialog(a);
  };
  const { mutate: refreshNow } = refresh;
  useEffect(() => {
    if (isRemote || action !== 'refresh') return;
    router.replace(pathname, { scroll: false });
    refreshNow();
  }, [action, isRemote, pathname, router, refreshNow]);

  const o = overview.data;
  const error = overview.error?.message;
  const details = () => setDialog('details');

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <ServerHeader overview={o} servers={servers.data} error={error} />
      {!o ? (
        <div className="mt-[1rem] flex flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line-strong text-center">
          <ServerOff className="h-[2.4rem] w-[2.4rem] text-muted" />
          <p className="mt-[0.8rem] text-[1rem] text-white">{overview.isLoading ? t('Connecting to the server agent…') : t('The server agent is not reachable')}</p>
          {error && <p className="mt-[0.3rem] max-w-[34rem] text-[0.84rem] text-ink-2">{error}</p>}
        </div>
      ) : (
        <div className="mt-[0.75rem] flex min-h-0 flex-1 flex-col gap-[0.8rem]">
          <div className="grid lg:h-[8.6rem] shrink-0 grid-cols-1 lg:grid-cols-2 gap-[0.8rem]">
            <SystemOverview system={o.system} online={!error} />
            <QuickActionsCard onAction={onAction} refreshing={refresh.isPending} readOnly={isRemote} />
          </div>
          <div className="grid lg:h-[15.6rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.8rem]">
            <CpuCard cpu={o.cpu} history={recentHistory.data} onMore={details} />
            <MemoryCard memory={o.memory} history={recentHistory.data} onMore={details} />
            <MotherboardCard board={o.board} onMore={details} />
            <SystemHealthCard items={o.health} />
          </div>
          <div className="grid lg:h-[10.45rem] shrink-0 grid-cols-1 lg:grid-cols-[minmax(0,1.445fr)_minmax(0,1fr)] gap-[0.8rem]">
            <NetworkCard net={o.network} history={recentHistory.data} onMore={details} />
            <ResourceTrends history={trends.data} window={window} onWindow={setWindow} />
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,2.02fr)_minmax(0,1fr)] gap-[0.8rem]">
            <StorageDevices disks={o.disks} />
            <ServerActivity />
          </div>
        </div>
      )}
      {dialog === 'terminal' && o && <TerminalDialog system={o.system} onClose={() => setDialog(null)} />}
      {dialog === 'details' && o && <SystemDetailsDialog o={o} onClose={() => setDialog(null)} />}
    </section>
  );
}
