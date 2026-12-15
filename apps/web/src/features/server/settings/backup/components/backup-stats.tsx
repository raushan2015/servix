// Author: RAUSHAN KUMAR CHAUDHARY
import { CheckCircle2, Database, FileText, ShieldCheck } from 'lucide-react';
import type { BackupOverviewData } from '@servix/types';
import { StatTile } from '@/features/server/settings/components/stat-tile';
import { t } from '@/lib/i18n';

export function BackupStats({ data }: { data: BackupOverviewData }) {
  const { summary, raidStatus } = data;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[0.7rem] lg:h-[5rem]">
      <StatTile
        icon={CheckCircle2}
        tone={summary.status === 'Healthy' ? 'green' : summary.status === 'Warning' ? 'amber' : 'red'}
        label={t('Backup Status')}
        value={
          <span className={summary.status === 'Healthy' ? 'text-green-500' : summary.status === 'Warning' ? 'text-amber-500' : 'text-red-500'}>
            {summary.status}
          </span>
        }
        sub={t('Last backup: {lastBackup}', { lastBackup: summary.lastBackup })}
        compact
      />
      <StatTile
        icon={Database}
        tone="blue"
        label={t('Total Backup Size')}
        value={summary.totalSize}
        sub={t('{snapshotCount} snapshots', { snapshotCount: summary.snapshotCount })}
        compact
      />
      <StatTile
        icon={FileText}
        tone="blue"
        label={t('Scheduled Jobs')}
        value={summary.scheduledJobs}
        sub={t('{successfulToday} {v2} written today', { successfulToday: summary.successfulToday, v2: summary.successfulToday === 1 ? "backup" : "backups" })}
        compact
      />
      <StatTile
        icon={ShieldCheck}
        tone={summary.recoveryReady ? 'green' : 'amber'}
        label={t('Recovery Ready')}
        value={
          <span className={summary.recoveryReady ? 'text-green-500' : 'text-amber-500'}>
            {summary.recoveryReady ? t('Yes') : t('No')}
          </span>
        }
        sub={summary.recoveryReady ? t('All systems restorable') : t('Configuration required')}
        compact
      />
      <StatTile
        icon={Database}
        tone={raidStatus.status === 'Healthy' ? 'green' : raidStatus.status === 'None' ? 'blue' : raidStatus.status === 'Degraded' ? 'amber' : raidStatus.status === 'Rebuilding' ? 'blue' : 'red'}
        label={t('RAID Status')}
        value={
          <span className={raidStatus.status === 'Healthy' ? 'text-green-500' : raidStatus.status === 'None' ? 'text-ink' : raidStatus.status === 'Degraded' ? 'text-amber-500' : raidStatus.status === 'Rebuilding' ? 'text-brand' : 'text-red-500'}>
            {raidStatus.status === 'None' ? t('No array') : raidStatus.status}
          </span>
        }
        sub={raidStatus.status === 'None' ? t('{diskCount} {v2}, not mirrored', { diskCount: raidStatus.diskCount, v2: raidStatus.diskCount === 1 ? 'drive' : 'drives' }) : t('{type} • {diskCount} disks', { type: raidStatus.type, diskCount: raidStatus.diskCount })}
        compact
      />
    </div>
  );
}
