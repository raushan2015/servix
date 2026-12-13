'use client';

import { AlertOctagon, Cpu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { PageHeader } from '@/components/page/page-header';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { t, tk } from '@/lib/i18n';
import { useEmergencyStopCompute } from '../api/actions/use-emergency-stop';

const COMPUTE_TABS = [
  { href: '/compute', labelKey: tk('Overview') },
  { href: '/compute/nodes', labelKey: tk('Nodes') },
  { href: '/compute/workloads', labelKey: tk('Workloads') },
  { href: '/compute/cooperation', labelKey: tk('Cooperation') },
  { href: '/compute/scheduler', labelKey: tk('Scheduler') },
  { href: '/compute/policies', labelKey: tk('Resource Policies') },
  { href: '/compute/protection', labelKey: tk('Protection') },
  { href: '/compute/allocations', labelKey: tk('Allocations') },
  { href: '/compute/diagnostics', labelKey: tk('Diagnostics') },
  { href: '/compute/activity', labelKey: tk('Activity') },
] as const;

export function ComputeHeader({
  title,
  subtitle,
  poolWide = false,
}: {
  title: string;
  subtitle: string;
  poolWide?: boolean;
}) {
  const pathname = usePathname();
  const { activeServer, isRemote } = useActiveServer();
  const me = useMe().data;
  const canEmergencyStop = me?.permissions.includes('compute:emergency:stop') ?? false;
  const stopMut = useEmergencyStopCompute();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const scopeLabel = poolWide
    ? t('Compute Overview — All Authorized Nodes')
    : `${title} — ${activeServer.name}`;

  return (
    <div className="space-y-[0.75rem]">
      <PageHeader
        title={scopeLabel}
        subtitle={subtitle}
        actions={
          !poolWide && canEmergencyStop ? (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={stopMut.isPending}
              className="flex h-[2.2rem] items-center gap-[0.45rem] rounded-[0.45rem] border border-red/50 bg-red/15 px-[0.85rem] text-[0.82rem] font-semibold text-red transition-colors hover:bg-red/25 disabled:opacity-50"
            >
              <AlertOctagon className="h-[0.95rem] w-[0.95rem]" />
              {t('Emergency Stop')}
            </button>
          ) : undefined
        }
      />

      {!poolWide && (
        <div className="flex flex-wrap items-center gap-[0.55rem] rounded-[0.45rem] border border-line bg-[#071528] px-[0.8rem] py-[0.45rem] text-[0.8rem] text-ink-2">
          <Cpu className="h-[0.9rem] w-[0.9rem] text-brand-2" />
          <span>{t('Target server')}:</span>
          <strong className="text-white">{activeServer.name}</strong>
          <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} compact />
          {isRemote && (
            <span className="text-[0.75rem] text-brand-2">
              {t('(Remote server selected via global switcher — policies remain owned by this destination server)')}
            </span>
          )}
        </div>
      )}

      <nav aria-label={t('Compute sections')} className="flex flex-wrap gap-[0.35rem] border-b border-line pb-[0.55rem]">
        {COMPUTE_TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`rounded-[0.4rem] px-[0.75rem] py-[0.38rem] text-[0.82rem] font-medium transition-colors ${
                active
                  ? 'border border-[#12305e] bg-nav-pill text-[#4aa8ff]'
                  : 'border border-transparent text-ink-2 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t(tab.labelKey)}
            </Link>
          );
        })}
      </nav>

      {confirmOpen && (
        <ConfirmDialog
          onClose={() => setConfirmOpen(false)}
          title={t('Activate Compute Emergency Stop')}
          body={t('Immediately withdraw eligible capacity, reject new reservations, and terminate active shared diagnostic workloads on {name}.', { name: activeServer.name })}
          confirm={t('Stop All Compute Workloads')}
          onConfirm={() => stopMut.mutateAsync('Administrator activated Emergency Stop from Compute panel')}
        />
      )}
    </div>
  );
}
