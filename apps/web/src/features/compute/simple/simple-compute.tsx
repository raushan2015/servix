// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronRight, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';
import { sections, type SimplePage } from './model';
import { ComputeNavigation } from './compute-navigation';
import { ComputeHome } from './compute-home';
import { ServerList } from './server-list';
import { SharingStatus } from './sharing-status';
import { SharingLimits } from './sharing-limits';
import { TaskPicker } from './task-picker';
import { ComputeApps } from './compute-apps';

export function SimpleCompute({ page }: { page: SimplePage }) {
  const { activeServer, activeId } = useActiveServer();
  const title = sections(t)[page];
  return (
    <section key={activeId} className="min-h-0 min-w-0 lg:overflow-y-auto pt-2 lg:pb-6 text-ink-2 [overflow-wrap:anywhere] lg:col-span-2 lg:col-start-2 lg:row-start-1">
      <div className="mx-auto max-w-[78rem] space-y-6 px-1 sm:px-3">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link href="/compute" className="text-lg font-bold text-ink">{t('Servix Compute')}</Link>
          <ChevronRight className="size-4 text-muted" />
          <span className="font-medium">{activeServer.name}</span>
          <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} />
          <Link href="/compute/advanced" className="ml-auto inline-flex items-center gap-2 text-sm hover:text-brand-2">
            <Settings2 className="size-4" />{t('Advanced')}
          </Link>
        </header>
        <ComputeNavigation page={page} />
        {page !== 'home' && <h1 className="text-3xl font-bold text-ink">{title}</h1>}
        {page === 'home' && <ComputeHome />}
        {page === 'servers' && <ServerList />}
        {page === 'tasks' && <TaskPicker />}
        {page === 'apps' && <ComputeApps />}
        {page === 'sharing' && <><SharingStatus settings /><SharingLimits /></>}
      </div>
      <ComputeNavigation page={page} compact />
    </section>
  );
}
