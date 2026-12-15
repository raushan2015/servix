// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ArchiveRestore } from 'lucide-react';
import { useState } from 'react';
import { SettingsHeader } from '@/features/server/settings/components/settings-header';
import { SettingsShell } from '@/features/server/settings/components/settings-shell';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { useFeedback } from '../use-feedback';
import { useBackupOverview } from './api/queries';
import { BackupNav } from './components/backup-nav';
import { BackupStats } from './components/backup-stats';
import { BackupOverviewChart } from './components/backup-overview-chart';
import { StorageUsage } from './components/storage-usage';
import { RecentBackups } from './components/recent-backups';
import { ScheduledJobs } from './components/scheduled-jobs';
import { RaidConfiguration } from './components/raid-configuration';
import { RecoveryTools } from './components/recovery-tools';
import { DisasterRecovery } from './components/disaster-recovery';
import { t } from '@/lib/i18n';

export function BackupView() {
  const { activeId, can, invalidate } = useServerApi();
  const backup = useBackupOverview();
  const [tab, setTab] = useState('overview');
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('storage:manage');
  const fb = useFeedback();

  const b = backup.data;

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={ArchiveRestore}
          crumb={t('Backup & Recovery')}
          title={t('Backup & Recovery')}
          subtitle={t('Protect your data with automated backups, snapshot management, and disaster recovery. Configure RAID for storage redundancy.')}
          updatedAt={backup.dataUpdatedAt || undefined}
          refreshing={backup.isFetching}
          onRefresh={() => void invalidate([['server', 'backup']])}
        />
      }
    >
      <div key={activeId} className="flex flex-col gap-[0.7rem] h-full min-h-0 flex-1">
        <BackupNav active={tab} onSelect={setTab} />
        <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />
        {b && tab === 'overview' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
            <BackupStats data={b} />
            
            <div className="flex flex-1 min-h-0 gap-[0.7rem] flex-col">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_26rem] gap-[0.7rem] min-h-0 flex-[2]">
                <BackupOverviewChart data={b.backupChart} />
                <StorageUsage usage={b.storageUsage} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_26rem] gap-[0.7rem] min-h-0 flex-[3]">
                <RecentBackups backups={b.recentBackups.slice(0, 12)} canManage={canManage} onViewAll={() => setTab('backups')} />
                <ScheduledJobs jobs={b.scheduledJobs} canManage={canManage} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_26rem] gap-[0.7rem] min-h-0 flex-[3]">
                <RaidConfiguration config={b.raidConfig} />
                <div className="flex flex-col gap-[0.7rem] min-h-0">
                  <RecoveryTools recoveryReady={b.summary.recoveryReady} onRestore={() => setTab('restore')} />
                  <DisasterRecovery config={b.disasterRecovery} />
                </div>
              </div>
            </div>
          </div>
        )}
        
        {b && tab === 'backups' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <RecentBackups backups={b.recentBackups.filter(x => x.type !== 'Snapshot')} title={t('All Backups')} hideViewAll canManage={canManage} />
          </div>
        )}
        {b && tab === 'snapshots' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <RecentBackups backups={b.recentBackups.filter(x => x.type === 'Snapshot')} title={t('Snapshots')} hideViewAll canManage={canManage} />
          </div>
        )}
        {b && tab === 'restore' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <RecoveryTools recoveryReady={b.summary.recoveryReady} />
          </div>
        )}
        {b && tab === 'raid-configuration' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <RaidConfiguration config={b.raidConfig} />
          </div>
        )}
        {b && tab === 'replication' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <DisasterRecovery config={b.disasterRecovery} />
          </div>
        )}
        {b && tab === 'disaster-recovery' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <DisasterRecovery config={b.disasterRecovery} />
          </div>
        )}
        {b && tab === 'settings' && (
          <div className="flex flex-col gap-[0.7rem] min-h-0 flex-1 h-full">
             <ScheduledJobs jobs={b.scheduledJobs} canManage={canManage} />
          </div>
        )}
      </div>
    </SettingsShell>
  );
}
