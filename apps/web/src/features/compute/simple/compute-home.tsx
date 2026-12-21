// Author: RAUSHAN KUMAR CHAUDHARY
import { Layers, ServerPlus, SlidersHorizontal, Zap } from 'lucide-react';
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useComputeAccess } from './use-compute-access';
import { shortcuts } from './model';
import { RecentTasks } from './recent-tasks';
import { ServerList } from './server-list';
import { SharingStatus } from './sharing-status';
import { heading, panel } from './styles';

const icons = { tasks: Zap, servers: ServerPlus, apps: Layers, sharing: SlidersHorizontal };

export function ComputeHome() {
  const { canConnectRead, canConnectRequest } = useActiveServer();
  const { allowed } = useComputeAccess();
  const actions = shortcuts(t, canConnectRead && canConnectRequest, allowed('compute:services:manage'), allowed('compute:policy:manage'));
  return <>
    <SharingStatus />
    <section className="space-y-3">
      <h2 className={heading}>{t('What do you want to do?')}</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {actions.map(({ id, title, hint }) => {
          const Icon = icons[id];
          return <Link key={id} href={`/compute/${id}`} className={panel + ' transition hover:border-brand max-sm:p-3'}>
            <Icon className="size-7 text-brand-2" />
            <div><strong className="block text-base sm:text-lg text-ink">{title}</strong><span className="text-sm">{hint}</span></div>
          </Link>;
        })}
      </div>
    </section>
    <div className="grid gap-5 md:grid-cols-2">
      <RecentTasks compact />
      <ServerList compact />
    </div>
  </>;
}
