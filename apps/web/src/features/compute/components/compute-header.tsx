// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { AlertOctagon, Cpu, Power } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { PageHeader } from '@/components/page/page-header';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { useServerApi } from '@/lib/use-server-api';
import { useMe } from '@/features/profile/api/queries';
import { t, tk } from '@/lib/i18n';
import { useEmergencyStopCompute } from '../api/actions/use-emergency-stop';
import { useToggleResourceSharing } from '../api/actions/use-toggle-sharing';
import { useComputeSchedulerConfig } from '../api/queries';

const COMPUTE_TABS = [
  { href: '/compute', labelKey: tk('Overview') },
  { href: '/compute/nodes', labelKey: tk('Nodes') },
  { href: '/compute/planner', labelKey: tk('Planner') },
  { href: '/compute/workloads', labelKey: tk('Workloads') },
  { href: '/compute/services', labelKey: tk('Services') },
  { href: '/compute/migrations', labelKey: tk('Migrations') },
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
  const { can } = useServerApi();
  const me = useMe().data;
  const canEmergencyStop = me?.permissions.includes('compute:emergency:stop') && can('compute:emergency:stop');
  const canManageSched = me?.permissions.includes('compute:scheduler:manage') && can('compute:scheduler:manage');
  const stopMut = useEmergencyStopCompute();
  const schedQ = useComputeSchedulerConfig(!poolWide);
  const toggleMut = useToggleResourceSharing();
  const [advanced, setAdvanced] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disableDialog, setDisableDialog] = useState(false);

  const sharingPending = schedQ.data && (schedQ.data.sharingCleanupPending ||
    schedQ.data.appliedSharingRevision !== schedQ.data.configRevision);
  const sharingEnabled = schedQ.data?.resourceSharingEnabled ?? false;

  const scopeLabel = poolWide
    ? t('Compute Overview')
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
        <div className="flex flex-wrap items-center justify-between gap-[0.65rem] rounded-[0.45rem] border border-line bg-[#071528] px-[0.8rem] py-[0.55rem] text-[0.8rem] text-ink-2">
          <div className="flex flex-wrap items-center gap-[0.55rem]">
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
          {schedQ.data && (
            <div className="flex items-center gap-[0.55rem]">
              <span className={`rounded-[0.35rem] border px-[0.5rem] py-[0.18rem] text-[0.74rem] font-semibold ${
                sharingPending ? 'border-amber/50 text-amber' : sharingEnabled ? 'border-green/45 bg-green/15 text-green' : 'border-line bg-white/5 text-ink-3'
              }`}>
                {sharingPending
                  ? `${t('Sharing')} · ${t('Pending')}`
                  : sharingEnabled ? t('Resource Sharing: ON') : t('Resource Sharing: OFF')}
              </span>
              {canManageSched && (
                <button
                  type="button"
                  disabled={toggleMut.isPending}
                  onClick={() => {
                    if (sharingEnabled) {
                      setDisableDialog(true);
                    } else {
                      toggleMut.mutate({ resourceSharingEnabled: true, drainAction: 'drain' });
                    }
                  }}
                  className={`flex items-center gap-[0.35rem] rounded-[0.4rem] border px-[0.65rem] py-[0.22rem] text-[0.76rem] font-medium transition-colors disabled:opacity-50 ${
                    sharingEnabled
                      ? 'border-amber/50 bg-amber/15 text-amber hover:bg-amber/25'
                      : 'border-brand/50 bg-brand/15 text-brand-2 hover:bg-brand/25'
                  }`}
                >
                  <Power className="h-[0.8rem] w-[0.8rem]" />
                  {sharingEnabled ? t('Disable Sharing') : t('Enable Resource Sharing')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <nav aria-label={t('Compute sections')} className="flex flex-wrap gap-[0.35rem] border-b border-line pb-[0.55rem]">
        {COMPUTE_TABS.filter(tab => !poolWide || advanced || ['/compute', '/compute/protection', '/compute/activity'].includes(tab.href)).map((tab) => {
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
        {poolWide && <button type="button" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)} className="px-3 text-[0.82rem] text-brand-2">
          {advanced ? t('Show less') : t('Advanced tools')}
        </button>}
      </nav>

      {disableDialog && (
        <ConfirmDialog
          onClose={() => setDisableDialog(false)}
          title={t('Disable Cooperative Resource Sharing')}
          body={t('Stopping resource sharing rejects all new incoming peer workloads and stops outgoing offloading while preserving ordinary local execution. Reclaim active shared workloads immediately or let them finish cleanly?')}
          confirm={t('Disable Sharing')}
          option={t('Disable & Reclaim Now')}
          onConfirm={(reclaim) => toggleMut.mutateAsync({ resourceSharingEnabled: false, drainAction: reclaim ? 'reclaim' : 'drain' })}
        />
      )}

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
