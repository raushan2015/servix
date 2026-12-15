// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { Package } from 'lucide-react';
import { useState } from 'react';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { HostTaskDialog } from '../components/host-task-dialog';
import { useFeedback } from '../use-feedback';
import { usePackagesOverview } from './api/queries';
import { SettingsHeader } from '../components/settings-header';
import { TopCards } from './components/top-cards';
import { SystemUpdateCard } from './components/system-update-card';
import { PackageManagementCard } from './components/package-management-card';
import { RepositoriesCard } from './components/repositories-card';
import { AutomaticUpdatesCard } from './components/automatic-updates-card';
import { AptCacheCard } from './components/apt-cache-card';
import { SettingsNav } from '../components/settings-nav';
import { PackageStatisticsCard } from './components/package-statistics-card';
import { t as tr } from '@/lib/i18n';

/** My Server › Settings › Packages & Updates (My-server-Settings-Packages-Updates.png). */
export function PackagesView() {
  const { activeId, can, invalidate } = useServerApi();
  const { data, isFetching, dataUpdatedAt } = usePackagesOverview();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('packages:manage');
  const fb = useFeedback();
  const [task, setTask] = useState<HostTask | null>(null);
  const card = data ? { data, canManage, report: fb.run, onTask: setTask } : null;

  return (
    <div key={activeId} className="flex min-h-full flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        title={tr('Packages & Updates')}
        crumb={tr('Packages & Updates')}
        icon={Package}
        subtitle={tr('Manage {v1} packages, repositories, security updates and system upgrades for your {v2} server.', { v1: data?.toolName?.split(' ')[0] ?? 'system', v2: data?.os.name ?? 'Linux' })}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={() => void invalidate([['server', 'packages'], ['server', 'system'], ['activity']])}
      />
      
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] gap-[0.8rem] pb-[1.5rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>
        
        <div className="flex min-h-0 flex-col overflow-y-auto pr-[1.25rem]">
          {data && <TopCards data={data} />}
          {(fb.error || fb.notice) && (
            <div className="mt-3">
              <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />
            </div>
          )}
          {data && !data.supported && <p className="mt-3 rounded-md border border-line bg-panel p-3 text-sm text-ink-2">{tr('No supported package manager (apt, dnf, yum, zypper, pacman, apk) was found on this server, so packages cannot be managed from here.')}</p>}
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="flex flex-col gap-4">
              {card && <SystemUpdateCard {...card} />}
              {card && <PackageManagementCard {...card} />}
            </div>
            <div className="flex flex-col gap-4">
              {card && <RepositoriesCard {...card} />}
              <div id="automatic-updates">{data && <AutomaticUpdatesCard data={data} />}</div>
              <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
                {card && <AptCacheCard {...card} />}
                {data && <PackageStatisticsCard data={data} />}
              </div>
            </div>
          </div>
        </div>
      </div>
      {task && (
        <HostTaskDialog
          title={task.title}
          taskId={task.id}
          onClose={() => setTask(null)}
          onDone={(t) => {
            void invalidate([['server', 'packages'], ['server', 'system'], ['activity']]);
            if (t.state === 'done') fb.setNotice(tr('{title}: finished.', { title: t.title }));
            else fb.setError(tr('{title}: failed{v2}. Open the log for details.', { title: t.title, v2: t.exitCode != null ? ` (exit ${t.exitCode})` : '' }));
          }}
        />
      )}
    </div>
  );
}
