// Author: RAUSHAN KUMAR CHAUDHARY
import { Power, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { useToggleResourceSharing } from '../api/actions/use-toggle-sharing';
import { useComputePolicy, useComputePool, useComputeSchedulerConfig } from '../api/queries';
import { selectedCapacity, sharingInfo, toggleCopy, usage } from './model';
import { button, panel, primary } from './styles';
import { useComputeAccess } from './use-compute-access';

export function SharingStatus({ settings = false }: { settings?: boolean }) {
  const { activeServer, activeId, isRemote } = useActiveServer();
  const { allowed } = useComputeAccess();
  const read = allowed('compute:assistance:monitor');
  const sched = useComputeSchedulerConfig(read);
  const readPolicy = allowed('compute:policy:read');
  const policy = useComputePolicy(readPolicy);
  const pool = useComputePool(!readPolicy);
  const toggle = useToggleResourceSharing();
  const [revision, confirm] = useState<number>();
  const config = sched.data;
  const Title = settings ? 'h2' : 'h1';
  if (!read || sched.isError || !config) return <div className={panel}>
    <Title className="text-xl text-ink">{!read || sched.isError ? t('Sharing status unavailable') : t('Loading…')}</Title>
    {read && sched.isError && <button className={button} onClick={() => void sched.refetch()}>{t('Retry')}</button>}
  </div>;
  const cap = readPolicy ? (policy.isError ? undefined : policy.data?.capacity)
    : selectedCapacity(pool.isError ? undefined : pool.data?.nodes, isRemote ? activeId : null);
  const { enabled, pending, emergency, title, description } = sharingInfo(t, config, cap);
  const copy = toggleCopy(enabled, activeServer.name, t);
  const bar = usage(cap);
  const healthy = !emergency && !pending && cap?.eligible;
  return <section className={panel + ' grid items-center gap-5 sm:p-8 md:grid-cols-[1fr_19rem] space-y-0!'}>
    <div className="min-w-0 space-y-4">
      <div className={'flex items-center gap-2 font-semibold ' + (healthy ? 'text-green' : emergency || pending ? 'text-amber' : 'text-brand-2')}>
        <span className="size-2.5 rounded-full bg-current" />
        {healthy ? t('Healthy') : t('Resource sharing')}
      </div>
      <Title className="text-3xl sm:text-[2.4rem] leading-tight font-bold text-ink">{title}</Title>
      <p>{description}</p>
      {bar && <div className="space-y-2">
        <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-line-strong">
          <div className="bg-brand" style={{ width: bar.apps + '%' }} />
          <div className="bg-green" style={{ width: bar.shared + '%' }} />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs sm:text-sm tabular-nums">
          <span>{t('Your apps')} {bar.apps}%</span><span>{t('Shared')} {bar.shared}%</span><span>{t('Free')} {bar.free}%</span>
        </div>
      </div>}
    </div>
    <div className="grid gap-3">
      {allowed('compute:scheduler:manage') && (enabled || !emergency) &&
        <button className={enabled ? button + ' bg-red! text-app!' : primary} disabled={toggle.isPending || pending}
          onClick={() => confirm(config.configRevision)}><Power className="size-5" />{copy.action}</button>}
      {emergency ? <Link href="/compute/protection" className={button}>{t('Review protection')}</Link>
        : !settings && <Link href="/compute/sharing" className={button}>{t('Sharing settings')}</Link>}
      <p className="flex flex-nowrap gap-2 text-sm"><ShieldCheck className="size-5 shrink-0 text-green" />
        {t('Limits leave room for your own apps when the server gets busy.')}</p>
    </div>
    {allowed('compute:scheduler:manage') && revision !== undefined && revision === config.configRevision && !pending &&
      <ConfirmDialog title={copy.title} body={copy.body} confirm={copy.action} option={copy.immediate} onClose={() => confirm(undefined)}
        onConfirm={reclaim => toggle.mutateAsync({ resourceSharingEnabled: !enabled, drainAction: reclaim ? 'reclaim' : 'drain' })} />}
  </section>;
}
