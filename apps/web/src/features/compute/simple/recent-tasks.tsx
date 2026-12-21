// Author: RAUSHAN KUMAR CHAUDHARY
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { timeAgo } from '@/lib/format';
import { useComputePlans } from '../api/queries';
import { planState } from './model';
import { heading, panel } from './styles';
import { useComputeAccess } from './use-compute-access';

export function RecentTasks({ compact = false }: { compact?: boolean }) {
  const read = useComputeAccess().allowed('compute:workloads:read');
  const plans = useComputePlans(20, read);
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={heading}>{t('Recent tasks')}</h2>
      <Link href={compact ? '/compute/tasks' : '/compute/planner'} className="text-brand-2">{t('View all')}</Link>
    </div>
    {!read || plans.isError ? <p>{t('Task history unavailable')}</p> : plans.isPending ? <p>{t('Loading…')}</p>
      : !plans.data.length ? <p>{t('No recent tasks.')}</p> :
      <ul className="divide-y divide-line-strong/70">
        {plans.data.slice(0, compact ? 3 : undefined).map(plan =>
          <li key={plan.id} className="flex flex-wrap items-center gap-2 py-3">
            <strong className="mr-auto text-ink">{plan.name}</strong>
            <span className={plan.state === 'completed' ? 'text-green' : plan.state === 'failed' ? 'text-amber' : 'text-brand-2'}>{planState(plan, t)}</span>
            <time suppressHydrationWarning className="text-sm">{timeAgo(plan.completedAt ?? plan.createdAt)}</time>
          </li>)}
      </ul>}
  </section>;
}
